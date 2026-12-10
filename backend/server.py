from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import logging
import uuid
import bcrypt
import jwt
import hmac
import hashlib
import base64
import asyncio
import re
import secrets
import smtplib
import time
from collections import defaultdict, deque
from email.message import EmailMessage
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ---------------- Config ----------------
def _env_required(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if not val:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return val


def _env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


MONGO_URL = _env_required('MONGO_URL')
DB_NAME = _env_required('DB_NAME')
JWT_SECRET = _env_required('JWT_SECRET')
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET must be at least 32 characters long")
JWT_ALG = "HS256"
# Admin account is seeded from env. No default password: the server refuses to start without one.
ADMIN_EMAIL = _env_required('ADMIN_EMAIL').lower()
ADMIN_PASSWORD = _env_required('ADMIN_PASSWORD')
# Optional demo account for Apple App Review / Google Play review. Only created when both are set.
REVIEW_EMAIL = os.environ.get('REVIEW_ACCOUNT_EMAIL', '').strip().lower()
REVIEW_PASSWORD = os.environ.get('REVIEW_ACCOUNT_PASSWORD', '').strip()
# Demo events are only for local/dev databases. Off unless explicitly enabled.
SEED_SAMPLE_EVENTS = os.environ.get('SEED_SAMPLE_EVENTS', '').strip().lower() in ('1', 'true', 'yes')

# AI profile scoring (optional). Uses the Anthropic API directly.
ANTHROPIC_API_KEY = os.environ.get('ANTHROPIC_API_KEY', '').strip()
AI_MODEL = os.environ.get('AI_MODEL', 'claude-opus-5-5').strip()

# Razorpay
RAZORPAY_KEY_ID = os.environ.get('RAZORPAY_KEY_ID', '').strip()
RAZORPAY_KEY_SECRET = os.environ.get('RAZORPAY_KEY_SECRET', '').strip()
RAZORPAY_WEBHOOK_SECRET = os.environ.get('RAZORPAY_WEBHOOK_SECRET', '').strip()
# Simulated payments are for local development ONLY. Never enable in production.
PAYMENTS_DEV_MOCK = _env_bool('PAYMENTS_DEV_MOCK', False)

# SMS OTP via MSG91 (https://msg91.com). Phone login is disabled unless configured.
MSG91_AUTH_KEY = os.environ.get('MSG91_AUTH_KEY', '').strip()
MSG91_OTP_TEMPLATE_ID = os.environ.get('MSG91_OTP_TEMPLATE_ID', '').strip()
# Prints OTPs to the server log instead of sending SMS. Local development ONLY.
OTP_DEV_LOG = _env_bool('OTP_DEV_LOG', False)

# Email (password reset). Any SMTP provider works: Gmail app password, Amazon SES, Zoho, Brevo...
SMTP_HOST = os.environ.get('SMTP_HOST', '').strip()
SMTP_PORT = int(os.environ.get('SMTP_PORT', '587') or 587)
SMTP_USER = os.environ.get('SMTP_USER', '').strip()
SMTP_PASSWORD = os.environ.get('SMTP_PASSWORD', '').strip()
SMTP_FROM = os.environ.get('SMTP_FROM', SMTP_USER).strip()

# Sign in with Apple: the iOS bundle id (and optional web Services ID) allowed as token audience.
APPLE_AUDIENCES = {a.strip() for a in os.environ.get('APPLE_AUDIENCES', 'net.aleeclub.app').split(',') if a.strip()}

# CORS: comma-separated list of web origins allowed to call the API.
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get('ALLOWED_ORIGINS', '').split(',') if o.strip()]

# Max request body (bytes). Photos are sent as base64, so keep this generous but bounded.
MAX_BODY_BYTES = int(os.environ.get('MAX_BODY_BYTES', str(25 * 1024 * 1024)))
MAX_PHOTO_CHARS = 3_000_000  # ~2.2 MB image after base64
MAX_PHOTOS_PER_APPLICATION = 8
MAX_PORTFOLIO_PHOTOS = 12

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Alee Club Talent API")
api = APIRouter(prefix="/api")
bearer = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
logger = logging.getLogger("alee")


# ---------------- Helpers ----------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


def create_token(user_id: str, role: str, exp_days: int = 7) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=exp_days),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_current_user(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    if not creds or not creds.credentials:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return user


# ---------------- Rate limiting ----------------
# Simple in-memory sliding-window limiter. Good enough for a single backend instance;
# switch to Redis if you run several instances behind a load balancer.
_rate_buckets: dict = defaultdict(deque)


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(key: str, limit: int, window_sec: int) -> None:
    now = time.monotonic()
    q = _rate_buckets[key]
    while q and now - q[0] > window_sec:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many attempts. Please wait a few minutes and try again.")
    q.append(now)


def hash_code(code: str) -> str:
    return hmac.new(JWT_SECRET.encode(), code.encode(), hashlib.sha256).hexdigest()


def normalize_phone(raw: str) -> str:
    """Return an Indian mobile number as 91XXXXXXXXXX (digits only)."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        digits = "91" + digits
    elif len(digits) == 11 and digits.startswith("0"):
        digits = "91" + digits[1:]
    if not re.fullmatch(r"91[6-9]\d{9}", digits):
        raise HTTPException(400, "Enter a valid 10-digit Indian mobile number")
    return digits


def phone_otp_enabled() -> bool:
    return bool(MSG91_AUTH_KEY and MSG91_OTP_TEMPLATE_ID) or OTP_DEV_LOG


def email_enabled() -> bool:
    return bool(SMTP_HOST and SMTP_FROM)


def payments_live() -> bool:
    return bool(RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)


async def send_sms_otp(phone: str, code: str) -> None:
    if OTP_DEV_LOG and not (MSG91_AUTH_KEY and MSG91_OTP_TEMPLATE_ID):
        logger.warning(f"[DEV OTP] {phone}: {code}")
        return
    import httpx
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.post(
            "https://control.msg91.com/api/v5/otp",
            params={"template_id": MSG91_OTP_TEMPLATE_ID, "mobile": phone, "otp": code},
            headers={"authkey": MSG91_AUTH_KEY, "Content-Type": "application/json"},
        )
    if r.status_code >= 300 or (r.json() or {}).get("type") == "error":
        logger.error(f"MSG91 send failed: {r.status_code} {r.text[:300]}")
        raise HTTPException(502, "Could not send OTP right now. Please try again.")


def _send_email_sync(to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = SMTP_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    if SMTP_PORT == 465:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=20) as smtp:
            if SMTP_USER:
                smtp.login(SMTP_USER, SMTP_PASSWORD)
            smtp.send_message(msg)
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as smtp:
            smtp.starttls()
            if SMTP_USER:
                smtp.login(SMTP_USER, SMTP_PASSWORD)
            smtp.send_message(msg)


async def send_email(to: str, subject: str, body: str) -> None:
    await asyncio.to_thread(_send_email_sync, to, subject, body)


def new_user_doc(**overrides) -> dict:
    doc = {
        "id": str(uuid.uuid4()),
        "name": "",
        "email": "",
        "phone": "",
        "password_hash": hash_password(secrets.token_hex(16)),
        "role": "participant",
        "verified": False,
        "age": None, "height_cm": None,
        "city": "", "category": "", "bio": "", "achievements": "",
        "profile_photo": "", "cover_photo": "",
        "portfolio_photos": [], "portfolio_videos": [],
        "social_instagram": "", "social_youtube": "",
        "auth_provider": "email",
        "referral_code": f"ALEE{uuid.uuid4().hex[:6].upper()}",
        "referred_by": "",
        "created_at": now_iso(),
    }
    doc.update(overrides)
    return doc


def public_user(user: dict) -> dict:
    user = dict(user)
    for k in ("password_hash", "_id", "apple_sub"):
        user.pop(k, None)
    return user


# ---------------- Models ----------------
class RegisterReq(BaseModel):
    name: str
    email: EmailStr
    password: str
    phone: Optional[str] = None
    city: Optional[str] = None


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordReq(BaseModel):
    email: EmailStr


class ResetPasswordReq(BaseModel):
    email: EmailStr
    reset_token: str
    new_password: str


class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    age: Optional[int] = None
    height_cm: Optional[int] = None
    city: Optional[str] = None
    category: Optional[str] = None
    bio: Optional[str] = None
    achievements: Optional[str] = None
    profile_photo: Optional[str] = None  # base64
    cover_photo: Optional[str] = None  # base64
    portfolio_photos: Optional[List[str]] = None
    portfolio_videos: Optional[List[str]] = None
    social_instagram: Optional[str] = None
    social_youtube: Optional[str] = None


class EventCreate(BaseModel):
    title: str
    subtitle: Optional[str] = ""
    description: str
    category: str  # miss-teen, mr-india, kids, etc
    city: str
    venue: str
    min_age: int = 13
    max_age: int = 30
    gender: Literal["male", "female", "any"] = "any"
    fee: int = 0  # in INR paise (regular)
    early_bird_fee: int = 0  # paise; 0 = no early bird
    early_bird_deadline: Optional[str] = ""  # ISO date; applies if today <= this date
    start_date: str  # ISO
    end_date: str
    application_deadline: str
    banner_image: Optional[str] = ""  # URL or base64
    eligibility: Optional[str] = ""
    prizes: Optional[str] = ""
    status: Literal["upcoming", "open", "closed", "completed"] = "open"


class ApplicationCreate(BaseModel):
    event_id: str
    full_name: str
    age: int
    gender: str
    city: str
    phone: str
    height_cm: Optional[int] = None
    bio: Optional[str] = ""
    achievements: Optional[str] = ""
    photos: List[str] = []  # base64
    videos: List[str] = []  # base64 (can be empty, videos are heavy)
    id_document: Optional[str] = None  # base64
    is_draft: bool = False
    # Required when the participant is under 18 (DPDP Act 2023 / store policies)
    guardian_name: Optional[str] = ""
    guardian_phone: Optional[str] = ""
    guardian_consent: bool = False


class ApplicationUpdateStatus(BaseModel):
    status: Literal["applied", "under_review", "shortlisted", "selected", "rejected"]
    feedback: Optional[str] = ""


class PaymentOrderReq(BaseModel):
    application_id: str


class PaymentVerifyReq(BaseModel):
    application_id: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    razorpay_signature: Optional[str] = None


class AIScoreReq(BaseModel):
    include_profile: bool = True


class PhoneStartReq(BaseModel):
    phone: str
    name: Optional[str] = ""
    city: Optional[str] = ""


class PhoneVerifyReq(BaseModel):
    phone: str
    code: str
    name: Optional[str] = ""
    city: Optional[str] = ""


class AppleAuthReq(BaseModel):
    identity_token: str
    full_name: Optional[str] = ""


class GoogleAuthReq(BaseModel):
    credential: str  # Google idToken from @react-native-google-signin/google-signin


class DeletionRequestReq(BaseModel):
    email: EmailStr
    phone: Optional[str] = ""
    reason: Optional[str] = ""


def _issue_session(user: dict) -> dict:
    token = create_token(user["id"], user["role"])
    return {"token": token, "user": public_user(user)}


@api.get("/config")
async def public_config():
    """Feature flags the app uses to show or hide login methods and payment UI."""
    return {
        "phone_otp_enabled": phone_otp_enabled(),
        "password_reset_enabled": email_enabled(),
        "apple_sign_in_enabled": bool(APPLE_AUDIENCES),
        "google_sign_in_enabled": bool(os.environ.get("GOOGLE_WEB_CLIENT_ID", "").strip()),
        "ai_scoring_enabled": bool(ANTHROPIC_API_KEY),
        "payments_mode": "live" if payments_live() else ("dev_mock" if PAYMENTS_DEV_MOCK else "disabled"),
        "razorpay_key_id": RAZORPAY_KEY_ID if payments_live() else None,
    }


@api.post("/auth/google")
async def google_auth(body: GoogleAuthReq, request: Request):
    """
    Verify a Google idToken received from the native Google Sign-In SDK
    (@react-native-google-signin/google-signin) or Google Identity Services (web)
    and issue our app JWT.
    """
    rate_limit(f"google:{client_ip(request)}", 30, 600)
    token_str = (body.credential or "").strip()
    if not token_str:
        raise HTTPException(400, "Missing Google credential")

    web_cid = os.environ.get("GOOGLE_WEB_CLIENT_ID", "").strip()
    ios_cid = os.environ.get("GOOGLE_IOS_CLIENT_ID", "").strip()
    android_cid = os.environ.get("GOOGLE_ANDROID_CLIENT_ID", "").strip()
    allowed_audiences = {c for c in (web_cid, ios_cid, android_cid) if c}
    if not allowed_audiences:
        raise HTTPException(503, "Google sign-in is not configured on the server")

    try:
        from google.oauth2 import id_token as g_id_token
        from google.auth.transport import requests as g_requests
        claims = g_id_token.verify_oauth2_token(token_str, g_requests.Request(), audience=None)
    except Exception as e:
        logger.warning(f"Google idToken verify failed: {e}")
        raise HTTPException(401, "Invalid or expired Google token")

    if claims.get("iss", "") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(401, "Invalid Google token issuer")
    if claims.get("aud", "") not in allowed_audiences:
        logger.warning(f"Google idToken aud mismatch: {claims.get('aud')}")
        raise HTTPException(401, "Google token audience mismatch")

    email = (claims.get("email") or "").lower().strip()
    if not email:
        raise HTTPException(400, "Google profile missing email")
    if not claims.get("email_verified"):
        raise HTTPException(401, "Google email not verified")
    name = claims.get("name") or claims.get("given_name") or "Star"
    picture = claims.get("picture") or ""

    user = await db.users.find_one({"email": email})
    if not user:
        user = new_user_doc(name=name, email=email, verified=True, profile_photo=picture, auth_provider="google")
        await db.users.insert_one(user)
    else:
        upd = {}
        if picture and not user.get("profile_photo"):
            upd["profile_photo"] = picture
        if name and not user.get("name"):
            upd["name"] = name
        if upd:
            await db.users.update_one({"id": user["id"]}, {"$set": upd})
            user.update(upd)
    return _issue_session(user)


_apple_jwks_client = None


@api.post("/auth/apple")
async def apple_auth(body: AppleAuthReq, request: Request):
    """Sign in with Apple. Verifies the identityToken against Apple's public keys."""
    rate_limit(f"apple:{client_ip(request)}", 30, 600)
    global _apple_jwks_client
    if not APPLE_AUDIENCES:
        raise HTTPException(503, "Sign in with Apple is not configured on the server")
    try:
        if _apple_jwks_client is None:
            _apple_jwks_client = jwt.PyJWKClient("https://appleid.apple.com/auth/keys", cache_keys=True)
        signing_key = await asyncio.to_thread(_apple_jwks_client.get_signing_key_from_jwt, body.identity_token)
        claims = jwt.decode(
            body.identity_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=list(APPLE_AUDIENCES),
            issuer="https://appleid.apple.com",
        )
    except Exception as e:
        logger.warning(f"Apple token verify failed: {e}")
        raise HTTPException(401, "Invalid or expired Apple sign-in")

    apple_sub = claims.get("sub")
    email = (claims.get("email") or "").lower().strip()
    if not apple_sub:
        raise HTTPException(401, "Invalid Apple sign-in")

    user = await db.users.find_one({"apple_sub": apple_sub})
    if not user and email:
        user = await db.users.find_one({"email": email})
        if user:
            await db.users.update_one({"id": user["id"]}, {"$set": {"apple_sub": apple_sub}})
    if not user:
        # Apple sends the email only on the very first sign-in; it may be a private relay address.
        user = new_user_doc(
            name=(body.full_name or "").strip() or "Star",
            email=email or f"{apple_sub}@apple.aleeclub.local",
            verified=True,
            auth_provider="apple",
            apple_sub=apple_sub,
        )
        await db.users.insert_one(user)
    return _issue_session(user)


OTP_TTL_SEC = 300
OTP_MAX_ATTEMPTS = 5


@api.post("/auth/phone/start")
async def phone_start(body: PhoneStartReq, request: Request):
    if not phone_otp_enabled():
        raise HTTPException(503, "Phone login is not available right now. Please use email, Google or Apple.")
    phone = normalize_phone(body.phone)
    rate_limit(f"otp-ip:{client_ip(request)}", 10, 3600)
    rate_limit(f"otp-phone:{phone}", 3, 600)
    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.otp_codes.update_one(
        {"phone": phone},
        {"$set": {
            "phone": phone,
            "code_hash": hash_code(code),
            "expires_at": time.time() + OTP_TTL_SEC,
            "attempts": 0,
            "created_at": now_iso(),
        }},
        upsert=True,
    )
    await send_sms_otp(phone, code)
    return {"sent": True, "message": "OTP sent to your mobile number."}


async def _check_otp(phone: str, code: str) -> None:
    rec = await db.otp_codes.find_one({"phone": phone})
    if not rec or rec.get("expires_at", 0) < time.time():
        raise HTTPException(401, "OTP expired. Please request a new one.")
    if rec.get("attempts", 0) >= OTP_MAX_ATTEMPTS:
        raise HTTPException(429, "Too many wrong attempts. Please request a new OTP.")
    if not hmac.compare_digest(rec.get("code_hash", ""), hash_code((code or "").strip())):
        await db.otp_codes.update_one({"phone": phone}, {"$inc": {"attempts": 1}})
        raise HTTPException(401, "Incorrect OTP")
    await db.otp_codes.delete_one({"phone": phone})


@api.post("/auth/phone/verify")
async def phone_verify(body: PhoneVerifyReq, request: Request):
    if not phone_otp_enabled():
        raise HTTPException(503, "Phone login is not available right now.")
    phone = normalize_phone(body.phone)
    rate_limit(f"otp-verify:{client_ip(request)}", 30, 600)
    await _check_otp(phone, body.code)
    local = phone[2:]
    user = await db.users.find_one({"phone": {"$in": [phone, local, "+" + phone]}})
    if not user:
        user = new_user_doc(
            name=(body.name or "").strip() or f"Star {local[-4:]}",
            email=f"{phone}@phone.aleeclub.local",
            phone=local,
            verified=True,
            city=body.city or "",
            auth_provider="phone",
        )
        await db.users.insert_one(user)
    else:
        upd = {"phone_verified": True}
        if body.name and not user.get("name"):
            upd["name"] = body.name
        if body.city and not user.get("city"):
            upd["city"] = body.city
        await db.users.update_one({"id": user["id"]}, {"$set": upd})
        user.update(upd)
    return _issue_session(user)


class PhoneConfirmReq(BaseModel):
    code: str


@api.post("/users/me/phone/send-otp")
async def my_phone_send_otp(request: Request, user: dict = Depends(get_current_user)):
    """Send an OTP to the logged-in user's own phone number (used to verify it)."""
    if not user.get("phone"):
        raise HTTPException(400, "Add a phone number to your profile first")
    return await phone_start(PhoneStartReq(phone=user["phone"]), request)


@api.post("/users/me/phone/verify")
async def my_phone_verify(body: PhoneConfirmReq, user: dict = Depends(get_current_user)):
    phone = normalize_phone(user.get("phone", ""))
    await _check_otp(phone, body.code)
    await db.users.update_one({"id": user["id"]}, {"$set": {"phone_verified": True}})
    return {"verified": True}


@api.post("/applications/{app_id}/phone/send-otp")
async def application_phone_send_otp(app_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Verify the contact number given on an application (does not log anyone in)."""
    appd = await db.applications.find_one({"id": app_id, "user_id": user["id"]})
    if not appd:
        raise HTTPException(404, "Application not found")
    return await phone_start(PhoneStartReq(phone=appd.get("phone", "")), request)


@api.post("/applications/{app_id}/phone/verify")
async def application_phone_verify(app_id: str, body: PhoneConfirmReq, user: dict = Depends(get_current_user)):
    appd = await db.applications.find_one({"id": app_id, "user_id": user["id"]})
    if not appd:
        raise HTTPException(404, "Application not found")
    await _check_otp(normalize_phone(appd.get("phone", "")), body.code)
    await db.applications.update_one({"id": app_id}, {"$set": {"phone_verified": True}})
    return {"verified": True}


# ---------------- Auth ----------------
@api.post("/auth/register")
async def register(body: RegisterReq, request: Request):
    rate_limit(f"register:{client_ip(request)}", 10, 3600)
    if len(body.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    phone = (body.phone or "").strip()
    if phone and await db.users.find_one({"phone": phone}):
        raise HTTPException(400, "Phone number already registered")
    # Everyone who self-registers is a participant. Admin / judge roles are granted by an admin.
    user = new_user_doc(
        name=body.name.strip(),
        email=email,
        phone=phone,
        password_hash=hash_password(body.password),
        city=body.city or "",
    )
    await db.users.insert_one(user)
    return _issue_session(user)


@api.post("/auth/login")
async def login(body: LoginReq, request: Request):
    email = body.email.lower()
    rate_limit(f"login-ip:{client_ip(request)}", 30, 600)
    rate_limit(f"login-email:{email}", 10, 900)
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(401, "Invalid email or password")
    return _issue_session(user)


RESET_TTL_SEC = 30 * 60


@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPasswordReq, request: Request):
    """Emails a 6-digit reset code. The response is the same whether or not the email exists."""
    if not email_enabled():
        raise HTTPException(503, "Password reset is not available right now. Please contact support.")
    email = body.email.lower()
    rate_limit(f"forgot-ip:{client_ip(request)}", 10, 3600)
    rate_limit(f"forgot-email:{email}", 3, 900)
    generic = {"sent": True, "message": "If this email is registered, a reset code has been sent to it."}
    user = await db.users.find_one({"email": email})
    if not user:
        return generic
    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.password_resets.update_one(
        {"email": email},
        {"$set": {"email": email, "token_hash": hash_code(code), "expires_at": time.time() + RESET_TTL_SEC,
                  "attempts": 0, "created_at": now_iso(), "used": False},
         "$unset": {"token": ""}},
        upsert=True,
    )
    try:
        await send_email(
            email,
            "Alee Club password reset code",
            f"Hello {user.get('name') or ''},\n\nYour Alee Club password reset code is {code}.\n"
            f"It is valid for 30 minutes. If you did not ask for this, you can ignore this email.\n\nTeam Alee Club",
        )
    except Exception as e:
        logger.error(f"Reset email failed for {email}: {e}")
        raise HTTPException(502, "Could not send the email right now. Please try again later.")
    return generic


@api.post("/auth/reset-password")
async def reset_password(body: ResetPasswordReq, request: Request):
    rate_limit(f"reset-ip:{client_ip(request)}", 20, 3600)
    if len(body.new_password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")
    email = body.email.lower()
    rec = await db.password_resets.find_one({"email": email, "used": False})
    if not rec or rec.get("expires_at", 0) < time.time() or rec.get("attempts", 0) >= 5:
        raise HTTPException(400, "Invalid or expired reset code")
    if not hmac.compare_digest(rec.get("token_hash", ""), hash_code(body.reset_token.strip())):
        await db.password_resets.update_one({"_id": rec["_id"]}, {"$inc": {"attempts": 1}})
        raise HTTPException(400, "Invalid or expired reset code")
    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(400, "Invalid or expired reset code")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(body.new_password)}})
    await db.password_resets.update_one({"_id": rec["_id"]}, {"$set": {"used": True, "used_at": now_iso()}})
    return {"reset": True, "message": "Password updated. Please log in with your new password."}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user


def _check_photo(value: Optional[str], label: str = "Photo") -> None:
    if value and len(value) > MAX_PHOTO_CHARS:
        raise HTTPException(413, f"{label} is too large. Please choose a smaller image.")


@api.put("/users/me")
async def update_me(body: UserUpdate, user: dict = Depends(get_current_user)):
    update = {k: v for k, v in body.dict().items() if v is not None}
    _check_photo(update.get("profile_photo"), "Profile photo")
    _check_photo(update.get("cover_photo"), "Cover photo")
    if update.get("portfolio_photos") is not None:
        if len(update["portfolio_photos"]) > MAX_PORTFOLIO_PHOTOS:
            raise HTTPException(400, f"You can add up to {MAX_PORTFOLIO_PHOTOS} portfolio photos")
        for ph in update["portfolio_photos"]:
            _check_photo(ph)
    if "phone" in update and update["phone"] != user.get("phone"):
        update["phone_verified"] = False
    if update:
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return updated


async def _delete_user_data(uid: str) -> None:
    """Delete a user's account and personal data. Paid applications are kept as an
    anonymised financial record (required for accounting / refunds), with all photos,
    videos, ID documents and contact details removed."""
    await db.applications.update_many(
        {"user_id": uid, "payment_status": "paid"},
        {"$set": {
            "user_deleted": True, "photos": [], "videos": [], "id_document": "",
            "phone": "", "bio": "", "achievements": "", "guardian_phone": "",
            "full_name": "Deleted user", "user_name": "Deleted user",
        }},
    )
    await db.applications.delete_many({"user_id": uid, "payment_status": {"$ne": "paid"}})
    await db.notifications.delete_many({"user_id": uid})
    await db.users.delete_one({"id": uid})


@api.delete("/users/me")
async def delete_me(user: dict = Depends(get_current_user)):
    """Self-service account deletion (Google Play + App Store requirement)."""
    if user.get("role") == "admin":
        raise HTTPException(400, "Admin accounts cannot be deleted from the app. Ask another admin.")
    await _delete_user_data(user["id"])
    email = user.get("email", "")
    if email:
        await db.password_resets.delete_many({"email": email})
    logger.info(f"User {user['id']} deleted their account")
    return {"deleted": True}


@api.post("/account-deletion-requests")
async def account_deletion_request(body: DeletionRequestReq, request: Request):
    """Public form (website) for people who no longer have the app installed."""
    rate_limit(f"delreq:{client_ip(request)}", 5, 3600)
    await db.deletion_requests.insert_one({
        "id": str(uuid.uuid4()),
        "email": body.email.lower(),
        "phone": (body.phone or "").strip(),
        "reason": (body.reason or "")[:1000],
        "status": "pending",
        "created_at": now_iso(),
    })
    return {"received": True, "message": "We have received your request. Your account will be deleted within 30 days."}


@api.get("/admin/deletion-requests")
async def admin_deletion_requests(admin: dict = Depends(require_admin)):
    items = await db.deletion_requests.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    for it in items:
        u = await db.users.find_one({"email": it["email"]}, {"_id": 0, "id": 1, "name": 1})
        it["user_id"] = (u or {}).get("id")
        it["user_name"] = (u or {}).get("name")
    return items


@api.post("/admin/deletion-requests/{rid}/complete")
async def admin_complete_deletion(rid: str, admin: dict = Depends(require_admin)):
    req = await db.deletion_requests.find_one({"id": rid})
    if not req:
        raise HTTPException(404, "Request not found")
    target = await db.users.find_one({"email": req["email"]})
    if target and target.get("role") == "admin":
        raise HTTPException(400, "Cannot delete an admin account this way")
    if target:
        await _delete_user_data(target["id"])
    await db.deletion_requests.update_one({"id": rid}, {"$set": {"status": "completed", "completed_at": now_iso()}})
    return {"completed": True, "user_found": bool(target)}


# ---------------- Events ----------------
@api.get("/events")
async def list_events(city: Optional[str] = None, category: Optional[str] = None, gender: Optional[str] = None):
    q = {}
    if city:
        q["city"] = {"$regex": re.escape(city), "$options": "i"}
    if category:
        q["category"] = category
    if gender and gender != "any":
        q["gender"] = {"$in": [gender, "any"]}
    items = await db.events.find(q, {"_id": 0}).sort("start_date", 1).to_list(500)
    return items


@api.get("/events/{event_id}")
async def get_event(event_id: str):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Event not found")
    return ev


@api.post("/events")
async def create_event(body: EventCreate, user: dict = Depends(require_admin)):
    eid = str(uuid.uuid4())
    doc = {"id": eid, **body.dict(), "created_at": now_iso()}
    await db.events.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/events/{event_id}")
async def update_event(event_id: str, body: EventCreate, user: dict = Depends(require_admin)):
    await db.events.update_one({"id": event_id}, {"$set": body.dict()})
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Event not found")
    return ev


@api.delete("/events/{event_id}")
async def delete_event(event_id: str, user: dict = Depends(require_admin)):
    await db.events.delete_one({"id": event_id})
    return {"ok": True}


# ---------------- Applications ----------------
def _effective_fee(event: dict) -> tuple[int, bool]:
    """Returns (fee_paise, is_early_bird) based on early_bird_deadline vs today."""
    eb_fee = int(event.get("early_bird_fee") or 0)
    eb_deadline = (event.get("early_bird_deadline") or "").strip()
    regular = int(event.get("fee") or 0)
    if eb_fee > 0 and eb_deadline:
        try:
            deadline_d = datetime.fromisoformat(eb_deadline[:10]).date()
            today = datetime.now(timezone.utc).date()
            if today <= deadline_d:
                return eb_fee, True
        except Exception:
            pass
    return regular, False


@api.post("/applications")
async def create_application(body: ApplicationCreate, user: dict = Depends(get_current_user)):
    event = await db.events.find_one({"id": body.event_id}, {"_id": 0})
    if not event:
        raise HTTPException(404, "Event not found")
    # prevent duplicate non-draft applications
    existing = await db.applications.find_one({
        "user_id": user["id"], "event_id": body.event_id, "is_draft": False
    })
    if existing and not body.is_draft:
        raise HTTPException(400, "You've already applied to this event")
    if len(body.photos) > MAX_PHOTOS_PER_APPLICATION:
        raise HTTPException(400, f"You can attach up to {MAX_PHOTOS_PER_APPLICATION} photos")
    for ph in body.photos:
        _check_photo(ph)
    _check_photo(body.id_document, "ID document")
    if not body.is_draft:
        if event.get("status") not in ("open", None):
            raise HTTPException(400, "Applications for this event are closed")
        min_age, max_age = event.get("min_age"), event.get("max_age")
        if min_age is not None and max_age is not None and not (int(min_age) <= body.age <= int(max_age)):
            raise HTTPException(400, f"This event is for ages {min_age}–{max_age}")
        if body.age < 18:
            if not body.guardian_consent or not (body.guardian_name or "").strip() or not (body.guardian_phone or "").strip():
                raise HTTPException(400, "For participants under 18, a parent or guardian must give consent and their name and phone number")

    effective_fee, is_eb = _effective_fee(event)
    aid = str(uuid.uuid4())
    doc = {
        "id": aid,
        "user_id": user["id"],
        "user_name": user.get("name", ""),
        "event_id": body.event_id,
        "event_title": event.get("title", ""),
        "full_name": body.full_name,
        "age": body.age,
        "gender": body.gender,
        "city": body.city,
        "phone": body.phone,
        "height_cm": body.height_cm,
        "bio": body.bio,
        "achievements": body.achievements,
        "photos": body.photos,
        "videos": body.videos,
        "id_document": body.id_document or "",
        "guardian_name": (body.guardian_name or "").strip(),
        "guardian_phone": (body.guardian_phone or "").strip(),
        "guardian_consent": bool(body.guardian_consent),
        "guardian_consent_at": now_iso() if body.guardian_consent else None,
        "is_draft": body.is_draft,
        "status": "draft" if body.is_draft else "applied",
        "payment_status": "pending" if effective_fee > 0 else "free",
        "feedback": "",
        "fee": effective_fee,
        "is_early_bird": is_eb,
        "timeline": [{"step": "applied", "at": now_iso(), "note": "Application submitted"}] if not body.is_draft else [],
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.applications.insert_one(doc)
    # notification
    if not body.is_draft:
        await db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "application_id": aid,
            "title": "Application submitted",
            "body": f"Your application for {event.get('title')} is received.",
            "type": "status",
            "read": False,
            "created_at": now_iso(),
        })
    doc.pop("_id", None)
    return doc


@api.get("/applications/mine")
async def my_applications(user: dict = Depends(get_current_user)):
    items = await db.applications.find(
        {"user_id": user["id"]},
        {"_id": 0, "photos": 0, "videos": 0, "id_document": 0}
    ).sort("created_at", -1).to_list(200)
    return items


@api.get("/applications/{app_id}")
async def get_application(app_id: str, user: dict = Depends(get_current_user)):
    appd = await db.applications.find_one({"id": app_id}, {"_id": 0})
    if not appd:
        raise HTTPException(404, "Application not found")
    if appd["user_id"] != user["id"] and user.get("role") != "admin":
        raise HTTPException(403, "Forbidden")
    return appd


@api.get("/applications")
async def admin_list_applications(
    status: Optional[str] = None, event_id: Optional[str] = None,
    user: dict = Depends(require_admin)
):
    q = {"is_draft": False}
    if status:
        q["status"] = status
    if event_id:
        q["event_id"] = event_id
    items = await db.applications.find(
        q, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0}
    ).sort("created_at", -1).to_list(500)
    return items


@api.put("/applications/{app_id}/status")
async def update_application_status(app_id: str, body: ApplicationUpdateStatus, user: dict = Depends(require_admin)):
    appd = await db.applications.find_one({"id": app_id})
    if not appd:
        raise HTTPException(404, "Application not found")
    step_map = {
        "under_review": "Screening in progress",
        "shortlisted": "Shortlisted for next round",
        "selected": "Selected — Congratulations!",
        "rejected": "Application not selected",
        "applied": "Application received",
    }
    new_entry = {"step": body.status, "at": now_iso(), "note": body.feedback or step_map.get(body.status, "")}
    await db.applications.update_one(
        {"id": app_id},
        {"$set": {"status": body.status, "feedback": body.feedback or "", "updated_at": now_iso()},
         "$push": {"timeline": new_entry}}
    )
    # notify user
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": appd["user_id"],
        "application_id": appd["id"],
        "title": f"Status update: {body.status.replace('_', ' ').title()}",
        "body": body.feedback or step_map.get(body.status, ""),
        "type": "status",
        "read": False,
        "created_at": now_iso(),
    })
    updated = await db.applications.find_one({"id": app_id}, {"_id": 0})
    return updated


# ---------------- Payments (Razorpay) ----------------
# Registration fees are for real-world events, so Razorpay is allowed on both Google Play
# and the App Store (no in-app purchase needed). Never sell digital content this way.

async def _mark_paid(appd: dict, order_id: str, payment_id: str, source: str) -> bool:
    """Idempotently mark an application paid. Returns True if this call changed it."""
    res = await db.applications.update_one(
        {"id": appd["id"], "payment_status": {"$ne": "paid"}},
        {"$set": {"payment_status": "paid", "updated_at": now_iso()},
         "$push": {"timeline": {"step": "paid", "at": now_iso(), "note": "Payment successful"}}},
    )
    await db.payments.update_one(
        {"order_id": order_id},
        {"$set": {"status": "paid", "payment_id": payment_id, "paid_at": now_iso(), "verified_by": source}},
    )
    if res.modified_count:
        await db.notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": appd["user_id"],
            "application_id": appd["id"],
            "title": "Payment received",
            "body": f"Your payment of ₹{appd.get('fee', 0)/100:.0f} for {appd.get('event_title')} is confirmed.",
            "type": "payment",
            "read": False,
            "created_at": now_iso(),
        })
    return bool(res.modified_count)


@api.post("/payments/create-order")
async def create_payment_order(body: PaymentOrderReq, user: dict = Depends(get_current_user)):
    appd = await db.applications.find_one({"id": body.application_id})
    if not appd or appd["user_id"] != user["id"]:
        raise HTTPException(404, "Application not found")
    if appd.get("is_draft"):
        raise HTTPException(400, "Submit your application before paying")
    if appd.get("payment_status") == "paid":
        raise HTTPException(400, "This application is already paid")
    amount = int(appd.get("fee", 0))
    if amount <= 0:
        raise HTTPException(400, "No payment is needed for this application")

    prefill = {"name": appd.get("full_name") or user.get("name", ""), "email": user.get("email", ""),
               "contact": appd.get("phone") or user.get("phone", "")}
    if prefill["email"].endswith(".local"):
        prefill["email"] = ""

    if payments_live():
        try:
            import razorpay
            rz = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))
            order = await asyncio.to_thread(rz.order.create, {
                "amount": amount,
                "currency": "INR",
                "receipt": f"app_{appd['id'][:20]}",
                "payment_capture": 1,
                "notes": {"application_id": appd["id"], "user_id": user["id"]},
            })
        except Exception as e:
            logger.error(f"Razorpay order failed: {e}")
            raise HTTPException(502, "Payment gateway is not responding. Please try again.")
        await db.payments.insert_one({
            "id": str(uuid.uuid4()),
            "application_id": appd["id"],
            "user_id": user["id"],
            "order_id": order["id"],
            "amount": amount,
            "status": "created",
            "created_at": now_iso(),
        })
        return {"mode": "live", "amount": amount, "currency": "INR", "order_id": order["id"],
                "key_id": RAZORPAY_KEY_ID, "event_title": appd.get("event_title", ""), "prefill": prefill}

    if PAYMENTS_DEV_MOCK:
        mock_order_id = f"order_mock_{uuid.uuid4().hex[:16]}"
        await db.payments.insert_one({
            "id": str(uuid.uuid4()), "application_id": appd["id"], "user_id": user["id"],
            "order_id": mock_order_id, "amount": amount, "status": "created", "mock": True,
            "created_at": now_iso(),
        })
        return {"mode": "dev_mock", "amount": amount, "currency": "INR", "order_id": mock_order_id,
                "key_id": None, "event_title": appd.get("event_title", ""), "prefill": prefill}

    raise HTTPException(503, "Online payment is not available right now. Please contact support.")


@api.post("/payments/verify")
async def verify_payment(body: PaymentVerifyReq, user: dict = Depends(get_current_user)):
    appd = await db.applications.find_one({"id": body.application_id})
    if not appd or appd["user_id"] != user["id"]:
        raise HTTPException(404, "Application not found")
    if not body.razorpay_order_id:
        raise HTTPException(400, "Missing order id")
    pay = await db.payments.find_one({
        "order_id": body.razorpay_order_id, "application_id": appd["id"], "user_id": user["id"],
    })
    if not pay:
        raise HTTPException(400, "Unknown payment order")
    if appd.get("payment_status") == "paid":
        return {"ok": True, "verified": True}

    if pay.get("mock"):
        # Only possible when the server runs with PAYMENTS_DEV_MOCK=true (local testing).
        if not PAYMENTS_DEV_MOCK or payments_live():
            raise HTTPException(400, "Payment signature verification failed")
        await _mark_paid(appd, pay["order_id"], "mock", "dev_mock")
        return {"ok": True, "verified": True}

    if not payments_live():
        raise HTTPException(503, "Payments are not configured")
    msg = f"{body.razorpay_order_id}|{body.razorpay_payment_id or ''}"
    expected = hmac.new(RAZORPAY_KEY_SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()
    if not body.razorpay_payment_id or not hmac.compare_digest(expected, body.razorpay_signature or ""):
        raise HTTPException(400, "Payment signature verification failed")
    await _mark_paid(appd, pay["order_id"], body.razorpay_payment_id, "checkout")
    return {"ok": True, "verified": True}


@api.post("/payments/webhook")
async def razorpay_webhook(request: Request):
    """Razorpay webhook (payment.captured / order.paid). Marks the application paid even if the
    app was closed before it could call /payments/verify. Configure the URL and secret in the
    Razorpay dashboard: https://<your-api-domain>/api/payments/webhook"""
    if not RAZORPAY_WEBHOOK_SECRET:
        raise HTTPException(503, "Webhook not configured")
    raw = await request.body()
    sig = request.headers.get("x-razorpay-signature", "")
    expected = hmac.new(RAZORPAY_WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        raise HTTPException(400, "Invalid signature")
    import json
    payload = json.loads(raw or b"{}")
    event = payload.get("event", "")
    if event not in ("payment.captured", "order.paid"):
        return {"ok": True, "ignored": event}
    entity = (payload.get("payload", {}).get("payment", {}) or {}).get("entity", {}) or {}
    order_id = entity.get("order_id")
    payment_id = entity.get("id", "")
    pay = await db.payments.find_one({"order_id": order_id}) if order_id else None
    if not pay:
        return {"ok": True, "ignored": "unknown order"}
    if int(entity.get("amount", 0)) < int(pay.get("amount", 0)):
        logger.error(f"Webhook amount mismatch for {order_id}")
        return {"ok": True, "ignored": "amount mismatch"}
    appd = await db.applications.find_one({"id": pay["application_id"]})
    if appd:
        await _mark_paid(appd, order_id, payment_id, "webhook")
    return {"ok": True}


@api.get("/payments/mine")
async def my_payments(user: dict = Depends(get_current_user)):
    items = await db.payments.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items


# ---------------- Certificates ----------------
@api.get("/certificates/mine")
async def my_certificates(user: dict = Depends(get_current_user)):
    apps = await db.applications.find(
        {"user_id": user["id"], "status": {"$in": ["selected", "shortlisted"]}},
        {"_id": 0, "photos": 0, "videos": 0, "id_document": 0}
    ).to_list(100)
    certs = []
    for a in apps:
        certs.append({
            "application_id": a["id"],
            "event_title": a.get("event_title"),
            "name": a.get("full_name"),
            "status": a.get("status"),
            "issued_at": a.get("updated_at"),
            "verification_id": f"ALEE-{a['id'][:8].upper()}",
        })
    return certs


@api.get("/certificates/{app_id}/pdf")
async def certificate_pdf(app_id: str, user: dict = Depends(get_current_user)):
    """Returns PDF as base64 data URI."""
    appd = await db.applications.find_one({"id": app_id})
    if not appd or appd["user_id"] != user["id"]:
        raise HTTPException(404, "Not found")
    if appd.get("status") not in ("selected", "shortlisted"):
        raise HTTPException(400, "Certificate not available yet")

    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfgen import canvas
    from reportlab.lib.colors import HexColor
    from io import BytesIO
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=landscape(A4))
    W, H = landscape(A4)
    # background
    c.setFillColor(HexColor("#050505"))
    c.rect(0, 0, W, H, fill=1, stroke=0)
    # gold border
    c.setStrokeColor(HexColor("#D4AF37"))
    c.setLineWidth(4)
    c.rect(30, 30, W - 60, H - 60)
    c.setLineWidth(1)
    c.rect(45, 45, W - 90, H - 90)

    c.setFillColor(HexColor("#D4AF37"))
    c.setFont("Helvetica-Bold", 14)
    c.drawCentredString(W / 2, H - 90, "ALEE CLUB")
    c.setFont("Helvetica", 10)
    c.drawCentredString(W / 2, H - 110, "TALENT DISCOVERY PLATFORM")

    c.setFillColor(HexColor("#FFFFFF"))
    c.setFont("Helvetica-Bold", 36)
    c.drawCentredString(W / 2, H - 170, "Certificate of Achievement")

    c.setFillColor(HexColor("#A1A1AA"))
    c.setFont("Helvetica", 12)
    c.drawCentredString(W / 2, H - 210, "This certificate is proudly presented to")

    c.setFillColor(HexColor("#D4AF37"))
    c.setFont("Helvetica-Bold", 30)
    c.drawCentredString(W / 2, H - 260, appd.get("full_name", ""))

    c.setFillColor(HexColor("#FFFFFF"))
    c.setFont("Helvetica", 14)
    status_text = "Selected" if appd.get("status") == "selected" else "Shortlisted"
    c.drawCentredString(W / 2, H - 300, f"for being {status_text} at")
    c.setFont("Helvetica-Bold", 18)
    c.drawCentredString(W / 2, H - 325, appd.get("event_title", ""))

    c.setFillColor(HexColor("#A1A1AA"))
    c.setFont("Helvetica", 10)
    c.drawCentredString(W / 2, 90, f"Verification ID: ALEE-{appd['id'][:8].upper()}")
    c.drawCentredString(W / 2, 75, f"Issued: {appd.get('updated_at', '')[:10]}")

    c.showPage()
    c.save()
    pdf_bytes = buf.getvalue()
    b64 = base64.b64encode(pdf_bytes).decode()
    return {"filename": f"certificate_{app_id}.pdf", "base64": b64, "mime": "application/pdf"}


# ---------------- Notifications ----------------
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    items = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items


@api.post("/notifications/{nid}/read")
async def mark_read(nid: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}


@api.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": {"$ne": True}}, {"$set": {"read": True}})
    return {"ok": True}


# ---------------- AI Profile Scoring ----------------
@api.post("/ai/score-profile")
async def score_profile(body: AIScoreReq, request: Request, user: dict = Depends(get_current_user)):
    if not ANTHROPIC_API_KEY:
        raise HTTPException(503, "AI scoring is not available right now")
    rate_limit(f"ai:{user['id']}", 5, 3600)
    import anthropic

    profile = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    # Only non-identifying profile fields are sent to the AI provider (no name, phone, email or photos).
    prompt = f"""Score this pageant / talent profile 0-100 and give brief, kind, constructive feedback.

Profile:
- Age: {profile.get('age','N/A')}
- City: {profile.get('city','N/A')}
- Category: {profile.get('category','N/A')}
- Height: {profile.get('height_cm','N/A')}cm
- Bio: {(profile.get('bio') or '')[:1500]}
- Achievements: {(profile.get('achievements') or '')[:1500]}
- Portfolio photos count: {len(profile.get('portfolio_photos') or [])}

Never comment on body shape, weight, skin colour or appearance. Focus on bio, achievements and completeness.
Return STRICTLY in this format:
SCORE: <number>
STRENGTHS: <one sentence>
IMPROVE: <one sentence>
RECOMMENDED_EVENTS: <comma-separated categories like miss-teen, mr-india, kids>"""

    try:
        ai = anthropic.AsyncAnthropic(api_key=ANTHROPIC_API_KEY)
        # Server-side fallback: if the model declines, the API retries on a fallback model in the same call.
        resp = await ai.beta.messages.create(
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            model=AI_MODEL,
            max_tokens=1024,
            system="You are a concise, supportive talent scout for Alee Club, an Indian pageant organisation.",
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIError as e:
        logger.error(f"AI score failed: {e}")
        raise HTTPException(502, "AI scoring failed. Please try again later.")
    if resp.stop_reason == "refusal":
        raise HTTPException(502, "AI scoring could not score this profile.")

    text = "".join(b.text for b in resp.content if b.type == "text")
    # parse
    out = {"raw": text, "score": None, "strengths": "", "improve": "", "recommended": []}
    for line in text.splitlines():
        low = line.strip()
        if low.upper().startswith("SCORE:"):
            try:
                out["score"] = int(''.join(ch for ch in low.split(":", 1)[1] if ch.isdigit()))
            except Exception:
                pass
        elif low.upper().startswith("STRENGTHS:"):
            out["strengths"] = low.split(":", 1)[1].strip()
        elif low.upper().startswith("IMPROVE:"):
            out["improve"] = low.split(":", 1)[1].strip()
        elif low.upper().startswith("RECOMMENDED_EVENTS:"):
            out["recommended"] = [x.strip() for x in low.split(":", 1)[1].split(",") if x.strip()]

    # save latest score
    await db.users.update_one({"id": user["id"]}, {"$set": {"ai_score": out}})
    return out


# ---------------- Admin Analytics ----------------
@api.get("/admin/analytics")
async def admin_analytics(user: dict = Depends(require_admin)):
    total_users = await db.users.count_documents({})
    total_events = await db.events.count_documents({})
    total_apps = await db.applications.count_documents({"is_draft": False})
    pipeline = [
        {"$match": {"is_draft": False}},
        {"$group": {"_id": "$status", "count": {"$sum": 1}}},
    ]
    by_status = {}
    async for doc in db.applications.aggregate(pipeline):
        by_status[doc["_id"]] = doc["count"]
    paid_pipeline = [
        {"$match": {"status": "paid"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    revenue = 0
    async for d in db.payments.aggregate(paid_pipeline):
        revenue = d["total"]
    return {
        "users": total_users,
        "events": total_events,
        "applications": total_apps,
        "by_status": by_status,
        "revenue_paise": revenue,
    }


@api.get("/admin/users")
async def admin_users(user: dict = Depends(require_admin)):
    items = await db.users.find(
        {},
        {"_id": 0, "password_hash": 0, "portfolio_photos": 0, "portfolio_videos": 0, "cover_photo": 0}
    ).sort("created_at", -1).to_list(500)
    # Batch-count applications per user in a single aggregation to avoid N+1
    user_ids = [it.get("id") for it in items if it.get("id")]
    counts_map: dict = {}
    if user_ids:
        pipeline = [
            {"$match": {"user_id": {"$in": user_ids}}},
            {"$group": {
                "_id": "$user_id",
                "application_count": {
                    "$sum": {"$cond": [{"$ne": ["$is_draft", True]}, 1, 0]}
                },
                "paid_count": {
                    "$sum": {"$cond": [{"$eq": ["$payment_status", "paid"]}, 1, 0]}
                },
            }},
        ]
        async for row in db.applications.aggregate(pipeline):
            counts_map[row["_id"]] = {
                "application_count": row.get("application_count", 0),
                "paid_count": row.get("paid_count", 0),
            }
    for it in items:
        stats = counts_map.get(it.get("id"), {})
        it["application_count"] = stats.get("application_count", 0)
        it["paid_count"] = stats.get("paid_count", 0)
    return items


@api.get("/admin/users/{uid}")
async def admin_user_detail(uid: str, user: dict = Depends(require_admin)):
    target = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    if not target:
        raise HTTPException(404, "User not found")
    apps = await db.applications.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    pays = await db.payments.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    certs = await db.certificates.find({"user_id": uid}, {"_id": 0}).sort("issued_at", -1).to_list(100)
    return {"user": target, "applications": apps, "payments": pays, "certificates": certs}


class AdminUserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[Literal["participant", "judge", "admin"]] = None
    verified: Optional[bool] = None
    city: Optional[str] = None
    phone: Optional[str] = None


@api.put("/admin/users/{uid}")
async def admin_update_user(uid: str, body: AdminUserUpdate, admin: dict = Depends(require_admin)):
    target = await db.users.find_one({"id": uid})
    if not target:
        raise HTTPException(404, "User not found")
    upd = {k: v for k, v in body.dict().items() if v is not None}
    if not upd:
        raise HTTPException(400, "Nothing to update")
    # Prevent demoting yourself out of admin (safety)
    if uid == admin["id"] and upd.get("role") and upd["role"] != "admin":
        raise HTTPException(400, "Cannot change your own admin role")
    await db.users.update_one({"id": uid}, {"$set": upd})
    updated = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    return updated


@api.delete("/admin/users/{uid}")
async def admin_delete_user(uid: str, admin: dict = Depends(require_admin)):
    if uid == admin["id"]:
        raise HTTPException(400, "Cannot delete your own account")
    target = await db.users.find_one({"id": uid})
    if not target:
        raise HTTPException(404, "User not found")
    await _delete_user_data(uid)
    return {"deleted": True}


@api.get("/admin/payments")
async def admin_payments(admin: dict = Depends(require_admin), status_q: Optional[str] = None):
    q = {}
    if status_q:
        q["status"] = status_q
    items = await db.payments.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    # Enrich each with applicant name + event title (single batched lookup)
    app_ids = list({p.get("application_id") for p in items if p.get("application_id")})
    user_ids = list({p.get("user_id") for p in items if p.get("user_id")})
    apps_map = {a["id"]: a async for a in db.applications.find({"id": {"$in": app_ids}}, {"_id": 0, "full_name": 1, "event_title": 1, "id": 1})}
    users_map = {u["id"]: u async for u in db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "name": 1, "email": 1, "phone": 1, "id": 1})}
    for p in items:
        a = apps_map.get(p.get("application_id"))
        u = users_map.get(p.get("user_id"))
        p["applicant_name"] = (a or {}).get("full_name") or (u or {}).get("name") or "-"
        p["event_title"] = (a or {}).get("event_title") or "-"
        p["user_email"] = (u or {}).get("email", "")
        p["user_phone"] = (u or {}).get("phone", "")
    # Totals
    total_paid = sum((p.get("amount", 0) for p in items if p.get("status") == "paid"))
    total_created = sum((p.get("amount", 0) for p in items))
    return {
        "items": items,
        "totals": {
            "count": len(items),
            "paid_count": sum(1 for p in items if p.get("status") == "paid"),
            "paid_paise": total_paid,
            "created_paise": total_created,
        }
    }


class BroadcastReq(BaseModel):
    title: str
    body: str
    audience: Literal["all", "participants", "paid", "selected"] = "all"


@api.post("/admin/broadcast")
async def admin_broadcast(req: BroadcastReq, admin: dict = Depends(require_admin)):
    """Send a notification to a target audience. Stored in notifications collection."""
    if req.audience == "all":
        users = await db.users.find({}, {"_id": 0, "id": 1}).to_list(2000)
    elif req.audience == "participants":
        users = await db.users.find({"role": "participant"}, {"_id": 0, "id": 1}).to_list(2000)
    elif req.audience == "paid":
        paid_uids = await db.applications.distinct("user_id", {"payment_status": "paid"})
        users = [{"id": u} for u in paid_uids]
    else:  # selected
        sel_uids = await db.applications.distinct("user_id", {"status": "selected"})
        users = [{"id": u} for u in sel_uids]
    if not users:
        return {"sent": 0}
    docs = [{
        "id": str(uuid.uuid4()),
        "user_id": u["id"],
        "title": req.title,
        "body": req.body,
        "type": "announcement",
        "read": False,
        "created_at": now_iso(),
    } for u in users]
    if docs:
        await db.notifications.insert_many(docs)
    return {"sent": len(docs)}


# Judge: read-only candidates list + score endpoint
class JudgeScoreReq(BaseModel):
    application_id: str
    score: int  # 0-100
    notes: Optional[str] = ""


@api.get("/judge/candidates")
async def judge_candidates(user: dict = Depends(get_current_user)):
    if user.get("role") not in ("judge", "admin"):
        raise HTTPException(403, "Judge access required")
    items = await db.applications.find(
        {"is_draft": False, "status": {"$in": ["under_review", "shortlisted", "selected"]}},
        {"_id": 0, "videos": 0, "id_document": 0}
    ).sort("created_at", -1).to_list(200)
    return items


@api.post("/judge/score")
async def judge_score(body: JudgeScoreReq, user: dict = Depends(get_current_user)):
    if user.get("role") not in ("judge", "admin"):
        raise HTTPException(403, "Judge access required")
    score = max(0, min(100, body.score))
    await db.applications.update_one(
        {"id": body.application_id},
        {"$push": {"judge_scores": {
            "judge_id": user["id"], "judge_name": user.get("name"),
            "score": score, "notes": body.notes, "at": now_iso(),
        }}}
    )
    return {"ok": True}


# ---------------- Site Settings (Sambita / Reality Show / Star Achievements) ----------------
DEFAULT_SETTINGS = {
    "sambita_video_url": "https://www.youtube.com/watch?v=NLKmt8J_QZg",
    "sambita_photo": "https://customer-assets.emergentagent.com/job_glamour-audition/artifacts/yo98546z_hom-abt.jpg",
    "reality_show_url": "https://www.aleeclub.net/video-gallery.php",
    "whatsapp_number": "919811126746",
    # Shown in the app and on the web (privacy policy, terms, profile). Admin can change it.
    "support_email": "alee_club97@yahoo.co.in",
    "whatsapp_message": "Hi, I want to know more about Alee Club Miss & Mr Teen India.",
    "star_achievements": [
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/2661121768210797.jpeg", "name": "Mishty & Raghav", "year": "Miss & Mr Teen India 2025", "video_url": ""},
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/6259601768210547.png", "name": "Fiona Wilfy Vas", "year": "Miss Teen India 2024", "video_url": ""},
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/4611851768210747.png", "name": "Anshul Rawat", "year": "Mr Teen India 2024", "video_url": ""},
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/6405521768210224.jpg", "name": "Mahee Sood", "year": "Miss Teen India 2023", "video_url": ""},
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/8368101768210471.jpg", "name": "Aarab Sharma", "year": "Mr Teen India 2023", "video_url": ""},
        {"img": "https://www.aleeclub.net/assets/upload-a/alee-events/walloffame/1601141768210146.jpg", "name": "Rifkah & Dheeren", "year": "Teen India 2022", "video_url": ""},
    ],
}


class SettingsUpdate(BaseModel):
    sambita_video_url: Optional[str] = None
    sambita_photo: Optional[str] = None
    reality_show_url: Optional[str] = None
    star_achievements: Optional[list] = None
    whatsapp_number: Optional[str] = None
    whatsapp_message: Optional[str] = None
    support_email: Optional[EmailStr] = None


@api.get("/settings")
async def get_settings():
    s = await db.settings.find_one({"_id": "site"}) or {}
    out = {**DEFAULT_SETTINGS, **{k: v for k, v in s.items() if k != "_id"}}
    return out


@api.put("/settings")
async def update_settings(body: SettingsUpdate, user: dict = Depends(require_admin)):
    upd = {k: v for k, v in body.dict().items() if v is not None}
    if upd.get("support_email"):
        upd["support_email"] = str(upd["support_email"]).strip().lower()
    if upd:
        await db.settings.update_one({"_id": "site"}, {"$set": upd}, upsert=True)
    s = await db.settings.find_one({"_id": "site"}) or {}
    return {**DEFAULT_SETTINGS, **{k: v for k, v in s.items() if k != "_id"}}


@api.post("/settings/star-achievements/add")
async def add_star(item: dict, user: dict = Depends(require_admin)):
    s = await db.settings.find_one({"_id": "site"}) or {}
    arr = s.get("star_achievements") or DEFAULT_SETTINGS["star_achievements"][:]
    arr.append({
        "img": item.get("img", ""),
        "name": item.get("name", ""),
        "year": item.get("year", ""),
        "video_url": item.get("video_url", ""),
    })
    await db.settings.update_one({"_id": "site"}, {"$set": {"star_achievements": arr}}, upsert=True)
    return {"ok": True, "count": len(arr)}


@api.delete("/settings/star-achievements/{idx}")
async def remove_star(idx: int, user: dict = Depends(require_admin)):
    s = await db.settings.find_one({"_id": "site"}) or {}
    arr = s.get("star_achievements") or DEFAULT_SETTINGS["star_achievements"][:]
    if 0 <= idx < len(arr):
        arr.pop(idx)
        await db.settings.update_one({"_id": "site"}, {"$set": {"star_achievements": arr}}, upsert=True)
    return {"ok": True, "count": len(arr)}


# ---------------- Health ----------------
@api.get("/")
async def root():
    return {"status": "ok", "service": "Alee Club API"}


app.include_router(api)


@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > MAX_BODY_BYTES:
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": "Upload too large"}, status_code=413)
    return await call_next(request)


# Mobile apps don't need CORS. Only the web build (and admin panel on the web) does.
app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# ---------------- Startup / Seeding ----------------
@app.on_event("startup")
async def startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("id", unique=True)
        await db.events.create_index("id", unique=True)
        await db.applications.create_index("id", unique=True)
        await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
    except Exception as e:
        logger.warning(f"index error: {e}")

    try:
        await db.users.create_index("apple_sub", unique=True, sparse=True)
        await db.otp_codes.create_index("phone", unique=True)
        await db.payments.create_index("order_id")
    except Exception as e:
        logger.warning(f"index error: {e}")

    # seed admin (credentials come only from env)
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        await db.users.insert_one(new_user_doc(
            name="Alee Admin", email=ADMIN_EMAIL, password_hash=hash_password(ADMIN_PASSWORD),
            role="admin", verified=True, city="Delhi", bio="Platform administrator",
        ))
        logger.info(f"Seeded admin: {ADMIN_EMAIL}")
    elif existing.get("role") != "admin" or not verify_password(ADMIN_PASSWORD, existing.get("password_hash", "")):
        # ADMIN_PASSWORD in .env is the source of truth (lets you recover a lost admin password)
        await db.users.update_one({"email": ADMIN_EMAIL},
                                  {"$set": {"role": "admin", "password_hash": hash_password(ADMIN_PASSWORD)}})

    # Optional demo account for App Store / Play Store reviewers
    if REVIEW_EMAIL and REVIEW_PASSWORD:
        review_existing = await db.users.find_one({"email": REVIEW_EMAIL})
        if not review_existing:
            await db.users.insert_one(new_user_doc(
                name="App Review Tester", email=REVIEW_EMAIL, password_hash=hash_password(REVIEW_PASSWORD),
                verified=True, age=21, height_cm=170, city="Delhi", category="miss-teen",
                bio="Demo account for app store reviewers", referral_code="ALEEREV001",
            ))
            logger.info(f"Seeded review account: {REVIEW_EMAIL}")
        elif not verify_password(REVIEW_PASSWORD, review_existing.get("password_hash", "")):
            await db.users.update_one({"email": REVIEW_EMAIL},
                                      {"$set": {"password_hash": hash_password(REVIEW_PASSWORD)}})

    # migration: ensure all existing events have early-bird fields
    await db.events.update_many(
        {"early_bird_fee": {"$exists": False}},
        {"$set": {"early_bird_fee": 90000, "early_bird_deadline": "2026-03-31", "fee": 120000}}
    )

    # migration: backfill referral_code on existing users
    async for u in db.users.find({"referral_code": {"$exists": False}}, {"id": 1}):
        await db.users.update_one(
            {"id": u["id"]},
            {"$set": {"referral_code": f"ALEE{uuid.uuid4().hex[:6].upper()}", "referred_by": ""}}
        )

    # seed sample events if empty (dev only, set SEED_SAMPLE_EVENTS=true)
    count = await db.events.count_documents({}) if SEED_SAMPLE_EVENTS else 1
    if count == 0:
        common = {
            "fee": 120000, "early_bird_fee": 90000,
            "early_bird_deadline": "2027-02-28",
            "banner_image": "", "status": "open",
        }
        samples = [
            {
                **common,
                "title": "Miss Teen India 2027 — Delhi Audition",
                "subtitle": "India's oldest official teen pageant",
                "description": "Alee Club Miss & Mr Teen India is one of the oldest and the only official contest in India for teenagers — an IQ and personality contest that also spreads HIV/AIDS awareness. Directed by Rampguru Sambita Bose.",
                "category": "miss-teen", "city": "Delhi", "venue": "Venue will be announced to shortlisted participants",
                "min_age": 13, "max_age": 19, "gender": "female",
                "start_date": "2027-04-15", "end_date": "2027-04-15", "application_deadline": "2027-03-31",
                "eligibility": "Girls aged 13–19",
                "prizes": "",
            },
            {
                **common,
                "title": "Mr Teen India 2027 — Delhi Audition",
                "subtitle": "India's oldest official teen pageant",
                "description": "Audition for Alee Club Mr Teen India — an IQ and personality contest for teenagers, directed by Rampguru Sambita Bose.",
                "category": "mr-teen", "city": "Delhi", "venue": "Venue will be announced to shortlisted participants",
                "min_age": 13, "max_age": 19, "gender": "male",
                "start_date": "2027-04-16", "end_date": "2027-04-16", "application_deadline": "2027-03-31",
                "eligibility": "Boys aged 13–19",
                "prizes": "",
            },
            {
                **common,
                "title": "Kids India 2027 — Delhi Audition",
                "subtitle": "Confidence and talent for young stars",
                "description": "A talent and personality showcase for kids. A parent or guardian registers and consents on the child's behalf and must accompany the child at the audition.",
                "category": "kids", "city": "Delhi", "venue": "Venue will be announced to shortlisted participants",
                "min_age": 6, "max_age": 12, "gender": "any",
                "start_date": "2027-04-17", "end_date": "2027-04-17", "application_deadline": "2027-03-31",
                "eligibility": "Kids aged 6–12, registered by a parent or guardian",
                "prizes": "",
            },
            {
                **common,
                "title": "Mrs India 2027",
                "subtitle": "Celebrating grace and purpose",
                "description": "Alee Club's platform for married women to showcase confidence, talent and social impact.",
                "category": "mrs", "city": "Delhi", "venue": "Venue will be announced to shortlisted participants",
                "min_age": 21, "max_age": 50, "gender": "female",
                "start_date": "2027-05-20", "end_date": "2027-05-20", "application_deadline": "2027-04-30",
                "eligibility": "Married women aged 21–50",
                "prizes": "",
            },
        ]
        for s in samples:
            s["id"] = str(uuid.uuid4())
            s["created_at"] = now_iso()
            await db.events.insert_one(s)
        logger.info(f"Seeded {len(samples)} sample events")


@app.on_event("shutdown")
async def shutdown():
    client.close()
