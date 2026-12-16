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


async def audit(admin: dict, action: str, target: str = "", details: Optional[dict] = None) -> None:
    """Append-only record of admin actions (Admin -> Audit Log). Never put secrets in details."""
    try:
        await db.audit_log.insert_one({
            "id": str(uuid.uuid4()), "at": now_iso(),
            "admin_id": admin.get("id"), "admin_name": admin.get("name") or admin.get("email", ""),
            "action": action, "target": target, "details": details or {},
        })
    except Exception as e:  # auditing must never break the action itself
        logger.warning(f"audit write failed: {e}")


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


# Razorpay keys can come from the server .env or be set by an admin in the panel
# (Admin -> Payment Settings). Keys saved by an admin win. Secrets are kept encrypted in
# the database and are never sent back to any client.
_GW_CACHE: dict = {"at": 0.0, "data": None}
GW_CACHE_SECONDS = 15


def _fernet():
    from cryptography.fernet import Fernet
    raw = os.environ.get("SETTINGS_ENCRYPTION_KEY", "").strip() or JWT_SECRET
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("alee-settings:" + raw).encode()).digest()))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt_secret(token: Optional[str]) -> str:
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except Exception:
        logger.error("Could not decrypt a saved payment secret (encryption key changed?). Re-enter it in Admin.")
        return ""


DEFAULT_OFFLINE_METHODS = {
    "upi_enabled": False, "upi_id": "", "upi_name": "",
    "bank_enabled": False, "bank_account_name": "", "bank_account_number": "", "bank_ifsc": "", "bank_name": "",
    "cash_enabled": False, "cash_instructions": "",
    "offline_note": "After paying, send the payment screenshot on WhatsApp. We will confirm your registration.",
}


async def gateway(force: bool = False) -> dict:
    """Effective payment configuration (admin-saved values first, then .env)."""
    if not force and _GW_CACHE["data"] is not None and time.time() - _GW_CACHE["at"] < GW_CACHE_SECONDS:
        return _GW_CACHE["data"]
    doc = await db.payment_gateway.find_one({"_id": "razorpay"}) or {}
    db_key = (doc.get("key_id") or "").strip()
    db_secret = decrypt_secret(doc.get("key_secret_enc"))
    if db_key and db_secret:
        key_id, key_secret, source = db_key, db_secret, "admin"
    else:
        key_id, key_secret, source = RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, ("server_env" if RAZORPAY_KEY_ID else "none")
    webhook = decrypt_secret(doc.get("webhook_secret_enc")) or RAZORPAY_WEBHOOK_SECRET
    data = {
        "key_id": key_id, "key_secret": key_secret, "webhook_secret": webhook, "source": source,
        "online_enabled": doc.get("online_enabled", True),
        "offline": {**DEFAULT_OFFLINE_METHODS, **(doc.get("offline") or {})},
    }
    _GW_CACHE.update(at=time.time(), data=data)
    return data


async def payments_live() -> bool:
    g = await gateway()
    return bool(g["online_enabled"] and g["key_id"] and g["key_secret"])


def _public_offline(off: dict) -> dict:
    out = {"note": off.get("offline_note", "")}
    if off.get("upi_enabled") and off.get("upi_id"):
        out["upi"] = {"id": off["upi_id"], "name": off.get("upi_name", "")}
    if off.get("bank_enabled") and off.get("bank_account_number"):
        out["bank"] = {k: off.get("bank_" + k, "") for k in ("account_name", "account_number", "ifsc", "name")}
    if off.get("cash_enabled"):
        out["cash"] = {"instructions": off.get("cash_instructions", "")}
    return out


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
    # Optional: agree to appear (name, city, photo) in public voting and results
    public_consent: bool = False
    stage_name: Optional[str] = ""
    # "self" or "child" (a parent registering their child)
    registering_for: Optional[str] = "self"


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
    g = await gateway()
    live = await payments_live()
    return {
        "phone_otp_enabled": phone_otp_enabled(),
        "password_reset_enabled": email_enabled(),
        "apple_sign_in_enabled": bool(APPLE_AUDIENCES),
        "google_sign_in_enabled": bool(os.environ.get("GOOGLE_WEB_CLIENT_ID", "").strip()),
        "ai_scoring_enabled": bool(ANTHROPIC_API_KEY),
        "payments_mode": "live" if live else ("dev_mock" if PAYMENTS_DEV_MOCK else "disabled"),
        "razorpay_key_id": g["key_id"] if live else None,
        "offline_payment": _public_offline(g["offline"]),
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
            "public_consent": False, "public_photo_url": "", "stage_name": "",
        }},
    )
    app_ids = await db.applications.distinct("id", {"user_id": uid})
    if app_ids:
        await db.polls.update_many({}, {"$pull": {"candidates": {"application_id": {"$in": app_ids}}}})
    await db.push_tokens.delete_many({"user_id": uid})
    await db.votes.delete_many({"user_id": uid})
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
    await audit(admin, "deletion_request.complete", rid, {"email": req.get("email")})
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
    await audit(user, "event.create", eid, {"title": doc.get("title")})
    return doc


@api.put("/events/{event_id}")
async def update_event(event_id: str, body: EventCreate, user: dict = Depends(require_admin)):
    await db.events.update_one({"id": event_id}, {"$set": body.dict()})
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(404, "Event not found")
    await audit(user, "event.update", event_id, {"title": ev.get("title")})
    return ev


@api.delete("/events/{event_id}")
async def delete_event(event_id: str, user: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "title": 1})
    await db.events.delete_one({"id": event_id})
    await audit(user, "event.delete", event_id, {"title": (ev or {}).get("title")})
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
    # One entry per person per event. A parent may register more than one child, so match on the name too.
    existing = await db.applications.find_one({
        "user_id": user["id"], "event_id": body.event_id, "is_draft": False,
        "full_name": {"$regex": f"^{re.escape(body.full_name.strip())}$", "$options": "i"},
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
        "public_consent": bool(body.public_consent),
        "stage_name": (body.stage_name or "").strip()[:60],
        "registering_for": "child" if body.registering_for == "child" else "self",
        "round_key": ((event.get("rounds") or [{}])[0].get("key") or "registration"),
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
        asyncio.create_task(_email_registration(user, event, doc))
    doc.pop("_id", None)
    return doc


async def _email_registration(user: dict, event: dict, app_doc: dict) -> None:
    """Emails the registration confirmation to the participant and a copy to the support inbox."""
    if not SMTP_HOST:
        return
    try:
        s = await db.settings.find_one({"_id": "site"}) or {}
        support = (s.get("support_email") or DEFAULT_SETTINGS["support_email"]).strip()
        reg_no = f"ALEE-{str(app_doc['id'])[:8].upper()}"
        fee = int(app_doc.get("fee") or 0)
        fee_line = (f"Registration fee: Rs {fee // 100}. Our team will email you how to pay it.\n"
                    if fee > 0 and app_doc.get("payment_status") != "paid" else "")
        name = app_doc.get("full_name") or user.get("name") or "there"
        body = (f"Hi {name},\n\nYour registration for {event.get('title', 'the audition')} is received.\n"
                f"Registration number: {reg_no}\n{fee_line}\n"
                f"Track your application in the Alee Club app (Journey tab).\n"
                f"Questions? Reply to this email or write to {support}.\n\nTeam Alee Club")
        email = (user.get("email") or "").strip()
        if email and not email.endswith(".local"):
            await send_email(email, f"Registration received: {event.get('title', 'Alee Club')} ({reg_no})", body)
        if support:
            info = (f"New registration {reg_no} for {event.get('title')}\n"
                    f"Name: {name}\nEmail: {email}\nPhone: {app_doc.get('phone') or user.get('phone') or ''}\n"
                    f"City: {app_doc.get('city') or ''}\nFee: Rs {fee // 100} ({app_doc.get('payment_status')})\n")
            await send_email(support, f"New registration {reg_no}: {event.get('title')}", info)
    except Exception as e:  # never break registration because of email
        logger.warning("registration email failed: %s", e)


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
    await audit(user, "application.status", app_id, {"status": body.status, "name": appd.get("full_name")})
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

    g = await gateway()
    if await payments_live():
        try:
            import razorpay
            rz = razorpay.Client(auth=(g["key_id"], g["key_secret"]))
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
                "key_id": g["key_id"], "event_title": appd.get("event_title", ""), "prefill": prefill}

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
        if not PAYMENTS_DEV_MOCK or await payments_live():
            raise HTTPException(400, "Payment signature verification failed")
        await _mark_paid(appd, pay["order_id"], "mock", "dev_mock")
        return {"ok": True, "verified": True}

    g = await gateway()
    if not g["key_secret"]:
        raise HTTPException(503, "Payments are not configured")
    msg = f"{body.razorpay_order_id}|{body.razorpay_payment_id or ''}"
    expected = hmac.new(g["key_secret"].encode(), msg.encode(), hashlib.sha256).hexdigest()
    if not body.razorpay_payment_id or not hmac.compare_digest(expected, body.razorpay_signature or ""):
        raise HTTPException(400, "Payment signature verification failed")
    await _mark_paid(appd, pay["order_id"], body.razorpay_payment_id, "checkout")
    return {"ok": True, "verified": True}


@api.post("/payments/webhook")
async def razorpay_webhook(request: Request):
    """Razorpay webhook (payment.captured / order.paid). Marks the application paid even if the
    app was closed before it could call /payments/verify. Configure the URL and secret in the
    Razorpay dashboard: https://<your-api-domain>/api/payments/webhook"""
    webhook_secret = (await gateway())["webhook_secret"]
    if not webhook_secret:
        raise HTTPException(503, "Webhook not configured")
    raw = await request.body()
    sig = request.headers.get("x-razorpay-signature", "")
    expected = hmac.new(webhook_secret.encode(), raw, hashlib.sha256).hexdigest()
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
    month = now_iso()[:7]
    manual = await db.ledger.find({"voided": {"$ne": True}}, {"_id": 0, "type": 1, "amount": 1, "date": 1}).to_list(50000)
    online = await _online_rows(None, None, None, None, None)
    fin_all = _summarise(manual + online)
    fin_month = _summarise([r for r in manual + online if (r.get("date") or "").startswith(month)])
    pending = await db.applications.find({"is_draft": False, "payment_status": "pending"},
                                         {"_id": 0, "fee": 1}).to_list(50000)
    today = now_iso()[:10]
    return {
        "users": total_users,
        "events": total_events,
        "applications": total_apps,
        "by_status": by_status,
        "revenue_paise": revenue,
        "finance": {
            "income_paise": fin_all["income_paise"], "expense_paise": fin_all["expense_paise"],
            "refund_paise": fin_all["refund_paise"], "net_paise": fin_all["net_paise"],
            "month_income_paise": fin_month["income_paise"], "month_expense_paise": fin_month["expense_paise"],
            "month_net_paise": fin_month["net_paise"],
            "pending_count": len(pending), "pending_paise": sum(int(p.get("fee", 0)) for p in pending),
            "by_month": fin_all["by_month"][-6:],
        },
        "today": {
            "applications": await db.applications.count_documents({"is_draft": False, "created_at": {"$gte": today}}),
            "users": await db.users.count_documents({"created_at": {"$gte": today}}),
        },
        "pending_deletions": await db.deletion_requests.count_documents({"status": {"$ne": "completed"}}),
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
    await audit(admin, "user.update", uid, {"email": target.get("email"), **upd})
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
    await audit(admin, "user.delete", uid, {"email": target.get("email")})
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
    title: str = Field(..., min_length=1, max_length=120)
    body: str = Field(..., min_length=1, max_length=2000)
    audience: Literal["all", "participants", "paid", "selected", "shortlisted", "event"] = "all"
    event_id: Optional[str] = None


async def _broadcast_user_ids(req: BroadcastReq) -> list:
    if req.audience == "all":
        return [u["id"] for u in await db.users.find({}, {"_id": 0, "id": 1}).to_list(100000)]
    if req.audience == "participants":
        return [u["id"] for u in await db.users.find({"role": "participant"}, {"_id": 0, "id": 1}).to_list(100000)]
    if req.audience == "paid":
        return await db.applications.distinct("user_id", {"payment_status": "paid"})
    if req.audience in ("selected", "shortlisted"):
        return await db.applications.distinct("user_id", {"status": req.audience})
    if not req.event_id:
        raise HTTPException(400, "Choose an event")
    return await db.applications.distinct("user_id", {"event_id": req.event_id, "is_draft": False})


@api.post("/admin/broadcast/preview")
async def admin_broadcast_preview(req: BroadcastReq, admin: dict = Depends(require_admin)):
    return {"recipients": len(set(await _broadcast_user_ids(req)))}


@api.post("/admin/broadcast")
async def admin_broadcast(req: BroadcastReq, admin: dict = Depends(require_admin)):
    """Send an in-app notification to a target audience and keep a history entry."""
    uids = sorted(set(await _broadcast_user_ids(req)))
    docs = [{
        "id": str(uuid.uuid4()), "user_id": uid, "title": req.title.strip(), "body": req.body.strip(),
        "type": "announcement", "read": False, "created_at": now_iso(),
    } for uid in uids]
    if docs:
        await db.notifications.insert_many(docs)
        asyncio.create_task(_safe_push(uids, req.title.strip(), req.body.strip(), {"link": ""}))
    rec = {"id": str(uuid.uuid4()), "title": req.title.strip(), "body": req.body.strip(), "audience": req.audience,
           "event_id": req.event_id, "sent": len(docs), "sent_by": admin.get("name") or admin.get("email"),
           "created_at": now_iso()}
    await db.broadcasts.insert_one(dict(rec))
    await audit(admin, "broadcast.send", rec["id"], {"audience": req.audience, "sent": len(docs), "title": rec["title"]})
    return {"sent": len(docs)}


@api.get("/admin/broadcasts")
async def admin_broadcasts(admin: dict = Depends(require_admin)):
    return await db.broadcasts.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)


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


# ---------------- Admin: Payment gateway settings ----------------
def _mask(v: str) -> str:
    return ("•" * 8 + v[-4:]) if v and len(v) > 4 else ("•" * 8 if v else "")


class GatewayUpdate(BaseModel):
    online_enabled: Optional[bool] = None
    key_id: Optional[str] = Field(None, max_length=100)
    key_secret: Optional[str] = Field(None, max_length=200)       # write-only
    webhook_secret: Optional[str] = Field(None, max_length=200)   # write-only
    clear_keys: Optional[bool] = None   # remove admin keys and fall back to the server .env
    offline: Optional[dict] = None


async def _gateway_view() -> dict:
    g = await gateway(force=True)
    doc = await db.payment_gateway.find_one({"_id": "razorpay"}) or {}
    key_id = g["key_id"]
    return {
        "online_enabled": g["online_enabled"],
        "live": await payments_live(),
        "source": g["source"],
        "key_id": key_id,
        "mode": "test" if key_id.startswith("rzp_test_") else ("live" if key_id.startswith("rzp_live_") else ""),
        "key_secret_set": bool(g["key_secret"]),
        "key_secret_hint": _mask(g["key_secret"])[-6:] if g["key_secret"] else "",
        "webhook_secret_set": bool(g["webhook_secret"]),
        "webhook_url_path": "/api/payments/webhook",
        "dev_mock": PAYMENTS_DEV_MOCK,
        "offline": g["offline"],
        "updated_at": doc.get("updated_at"),
        "updated_by": doc.get("updated_by"),
    }


@api.get("/admin/payment-gateway")
async def admin_get_gateway(admin: dict = Depends(require_admin)):
    return await _gateway_view()


@api.put("/admin/payment-gateway")
async def admin_update_gateway(body: GatewayUpdate, admin: dict = Depends(require_admin)):
    upd: dict = {}
    changed: list = []
    if body.online_enabled is not None:
        upd["online_enabled"] = body.online_enabled; changed.append("online_enabled")
    if body.clear_keys:
        upd.update(key_id="", key_secret_enc="", webhook_secret_enc=""); changed.append("cleared_keys")
    if body.key_id is not None and body.key_id.strip():
        kid = body.key_id.strip()
        if not re.fullmatch(r"rzp_(test|live)_[A-Za-z0-9]{6,40}", kid):
            raise HTTPException(400, "Key ID should look like rzp_live_XXXX or rzp_test_XXXX")
        upd["key_id"] = kid; changed.append("key_id")
    if body.key_secret is not None and body.key_secret.strip():
        upd["key_secret_enc"] = encrypt_secret(body.key_secret.strip()); changed.append("key_secret")
    if body.webhook_secret is not None and body.webhook_secret.strip():
        upd["webhook_secret_enc"] = encrypt_secret(body.webhook_secret.strip()); changed.append("webhook_secret")
    if body.offline is not None:
        off = {}
        for k, default in DEFAULT_OFFLINE_METHODS.items():
            v = body.offline.get(k, default)
            off[k] = bool(v) if isinstance(default, bool) else str(v or "").strip()[:500]
        if off["upi_id"] and not re.fullmatch(r"[\w.\-]{2,}@[A-Za-z]{2,}", off["upi_id"]):
            raise HTTPException(400, "UPI ID looks wrong (example: aleeclub@okhdfcbank)")
        if off["bank_ifsc"] and not re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", off["bank_ifsc"].upper()):
            raise HTTPException(400, "IFSC code looks wrong (example: HDFC0001234)")
        off["bank_ifsc"] = off["bank_ifsc"].upper()
        upd["offline"] = off; changed.append("offline_methods")
    # A new key id without a matching secret would silently break checkout.
    doc = await db.payment_gateway.find_one({"_id": "razorpay"}) or {}
    final_key = upd.get("key_id", doc.get("key_id", "") if not body.clear_keys else "")
    final_secret = upd.get("key_secret_enc", doc.get("key_secret_enc", "") if not body.clear_keys else "")
    if bool(final_key) != bool(final_secret):
        raise HTTPException(400, "Enter both the Key ID and the Key Secret")
    if not upd:
        raise HTTPException(400, "Nothing to update")
    upd.update(updated_at=now_iso(), updated_by=admin.get("name") or admin.get("email"))
    await db.payment_gateway.update_one({"_id": "razorpay"}, {"$set": upd}, upsert=True)
    await audit(admin, "payment_gateway.update", "razorpay", {"changed": changed})
    return await _gateway_view()


@api.post("/admin/payment-gateway/test")
async def admin_test_gateway(admin: dict = Depends(require_admin)):
    g = await gateway(force=True)
    if not (g["key_id"] and g["key_secret"]):
        raise HTTPException(400, "Razorpay keys are not set")
    try:
        import razorpay
        rz = razorpay.Client(auth=(g["key_id"], g["key_secret"]))
        await asyncio.to_thread(rz.order.all, {"count": 1})
    except Exception as e:
        msg = str(e)
        if "Authentication" in msg or "401" in msg:
            raise HTTPException(400, "Razorpay rejected these keys. Check the Key ID and Secret.")
        raise HTTPException(502, "Could not reach Razorpay. Try again in a minute.")
    await audit(admin, "payment_gateway.test", "razorpay", {"ok": True})
    return {"ok": True, "mode": "test" if g["key_id"].startswith("rzp_test_") else "live"}


# ---------------- Admin: Ledger (manual accounts book) ----------------
LEDGER_TYPES = ("income", "expense", "refund")
LEDGER_METHODS = ("cash", "upi", "bank", "cheque", "card", "razorpay", "other")
DEFAULT_LEDGER_CATEGORIES = {
    "income": ["Registration fee", "Sponsorship", "Ticket sales", "Merchandise", "Other income"],
    "expense": ["Venue", "Travel", "Marketing", "Salaries", "Photography", "Prizes", "Printing", "Food", "Other expense"],
    "refund": ["Fee refund", "Other refund"],
}


class LedgerEntryReq(BaseModel):
    type: Literal["income", "expense", "refund"]
    amount: float = Field(..., gt=0, le=10_000_000)          # rupees
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    category: str = Field("", max_length=60)
    method: Literal["cash", "upi", "bank", "cheque", "card", "razorpay", "other"] = "cash"
    party: str = Field("", max_length=120)                    # paid by / paid to
    reference: str = Field("", max_length=120)                # receipt no / UTR / cheque no
    notes: str = Field("", max_length=1000)
    event_id: Optional[str] = None
    application_id: Optional[str] = None


class LedgerVoidReq(BaseModel):
    reason: str = Field(..., min_length=3, max_length=300)


def _to_paise(rupees: float) -> int:
    return int(round(rupees * 100))


async def _ledger_doc(body: LedgerEntryReq, admin: dict) -> dict:
    ev_title = ""
    if body.event_id:
        ev = await db.events.find_one({"id": body.event_id}, {"_id": 0, "title": 1})
        if not ev:
            raise HTTPException(400, "Event not found")
        ev_title = ev.get("title", "")
    return {
        "type": body.type, "amount": _to_paise(body.amount), "date": body.date,
        "category": body.category.strip() or DEFAULT_LEDGER_CATEGORIES[body.type][0],
        "method": body.method, "party": body.party.strip(), "reference": body.reference.strip(),
        "notes": body.notes.strip(), "event_id": body.event_id or None, "event_title": ev_title,
        "application_id": body.application_id or None,
    }


async def _next_voucher(kind: str) -> str:
    prefix = {"income": "RCT", "expense": "EXP", "refund": "RFD"}[kind]
    res = await db.counters.find_one_and_update(
        {"_id": f"ledger_{kind}"}, {"$inc": {"seq": 1}}, upsert=True, return_document=True)
    seq = (res or {}).get("seq", 1)
    return f"{prefix}-{seq:05d}"


async def _ledger_insert(doc: dict, admin: dict, source: str = "manual") -> dict:
    full = {
        "id": str(uuid.uuid4()), "voucher_no": await _next_voucher(doc["type"]), **doc,
        "source": source, "voided": False,
        "created_by": admin.get("name") or admin.get("email"), "created_by_id": admin.get("id"),
        "created_at": now_iso(), "updated_at": now_iso(),
    }
    await db.ledger.insert_one(dict(full))
    full.pop("_id", None)
    return full


def _ledger_query(frm, to, type_, method, category, event_id, q, include_voided) -> dict:
    query: dict = {}
    if not include_voided:
        query["voided"] = {"$ne": True}
    if frm or to:
        query["date"] = {**({"$gte": frm} if frm else {}), **({"$lte": to} if to else {})}
    if type_:
        query["type"] = type_
    if method:
        query["method"] = method
    if category:
        query["category"] = category
    if event_id:
        query["event_id"] = event_id
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"party": rx}, {"reference": rx}, {"notes": rx}, {"voucher_no": rx}, {"category": rx}]
    return query


async def _online_rows(frm, to, method, event_id, q) -> list:
    """Paid Razorpay payments shown in the ledger as read-only income rows."""
    if method and method != "razorpay":
        return []
    pq: dict = {"status": {"$in": ["paid", "refunded"]}, "verified_by": {"$ne": "offline"}}
    if not PAYMENTS_DEV_MOCK:
        pq["mock"] = {"$ne": True}
    pays = await db.payments.find(pq, {"_id": 0}).to_list(20000)
    app_ids = list({p.get("application_id") for p in pays})
    apps = {a["id"]: a async for a in db.applications.find(
        {"id": {"$in": app_ids}}, {"_id": 0, "id": 1, "full_name": 1, "event_title": 1, "event_id": 1})}
    rows = []
    for p in pays:
        d = (p.get("paid_at") or p.get("created_at") or "")[:10]
        if (frm and d < frm) or (to and d > to):
            continue
        a = apps.get(p.get("application_id"), {})
        if event_id and a.get("event_id") != event_id:
            continue
        row = {
            "id": "rzp_" + (p.get("payment_id") or p.get("order_id") or p.get("id", "")),
            "voucher_no": "ONLINE", "type": "income", "amount": int(p.get("amount", 0)), "date": d,
            "category": "Registration fee", "method": "razorpay", "party": a.get("full_name", ""),
            "reference": p.get("payment_id") or p.get("order_id", ""), "notes": "Paid online in the app",
            "event_id": a.get("event_id"), "event_title": a.get("event_title", ""),
            "application_id": p.get("application_id"), "source": "online", "voided": False,
            "created_by": "Razorpay", "created_at": p.get("paid_at") or p.get("created_at"),
        }
        if q and q.lower() not in " ".join(str(row[k]) for k in ("party", "reference", "event_title")).lower():
            continue
        rows.append(row)
    return rows


def _summarise(rows: list) -> dict:
    tot = {"income": 0, "expense": 0, "refund": 0}
    by_method: dict = {}
    by_category: dict = {}
    by_month: dict = {}
    for r in rows:
        if r.get("voided"):
            continue
        t, amt = r["type"], int(r.get("amount", 0))
        tot[t] += amt
        sign = 1 if t == "income" else -1
        by_method[r.get("method", "other")] = by_method.get(r.get("method", "other"), 0) + sign * amt
        key = f"{t}:{r.get('category', '')}"
        by_category[key] = by_category.get(key, 0) + amt
        m = (r.get("date") or "")[:7]
        bm = by_month.setdefault(m, {"month": m, "income": 0, "expense": 0, "refund": 0})
        bm[t] += amt
    return {
        "income_paise": tot["income"], "expense_paise": tot["expense"], "refund_paise": tot["refund"],
        "net_paise": tot["income"] - tot["expense"] - tot["refund"],
        "by_method": by_method,
        "by_category": [{"type": k.split(":", 1)[0], "category": k.split(":", 1)[1], "amount_paise": v}
                        for k, v in sorted(by_category.items(), key=lambda kv: -kv[1])],
        "by_month": sorted(by_month.values(), key=lambda x: x["month"]),
    }


@api.get("/admin/ledger")
async def admin_ledger(
    admin: dict = Depends(require_admin),
    frm: Optional[str] = None, to: Optional[str] = None, type: Optional[str] = None,
    method: Optional[str] = None, category: Optional[str] = None, event_id: Optional[str] = None,
    q: Optional[str] = None, include_online: bool = True, include_voided: bool = False,
):
    manual = await db.ledger.find(
        _ledger_query(frm, to, type, method, category, event_id, q, include_voided), {"_id": 0}
    ).to_list(20000)
    online = []
    if include_online and type in (None, "", "income") and category in (None, "", "Registration fee"):
        online = await _online_rows(frm, to, method, event_id, q)
    rows = sorted(manual + online, key=lambda r: (r.get("date") or "", r.get("created_at") or ""), reverse=True)
    return {"items": rows, "summary": _summarise(rows)}


@api.get("/admin/ledger/meta")
async def admin_ledger_meta(admin: dict = Depends(require_admin)):
    s = await db.settings.find_one({"_id": "site"}) or {}
    cats = s.get("ledger_categories") or DEFAULT_LEDGER_CATEGORIES
    events = await db.events.find({}, {"_id": 0, "id": 1, "title": 1, "city": 1}).sort("date", -1).to_list(500)
    return {"types": LEDGER_TYPES, "methods": LEDGER_METHODS, "categories": cats, "events": events}


@api.post("/admin/ledger")
async def admin_ledger_create(body: LedgerEntryReq, admin: dict = Depends(require_admin)):
    entry = await _ledger_insert(await _ledger_doc(body, admin), admin)
    await audit(admin, "ledger.create", entry["id"], {"voucher": entry["voucher_no"], "type": entry["type"],
                                                       "amount": entry["amount"], "category": entry["category"]})
    return entry


@api.put("/admin/ledger/{eid}")
async def admin_ledger_update(eid: str, body: LedgerEntryReq, admin: dict = Depends(require_admin)):
    cur = await db.ledger.find_one({"id": eid}, {"_id": 0})
    if not cur:
        raise HTTPException(404, "Entry not found")
    if cur.get("voided"):
        raise HTTPException(400, "A voided entry cannot be edited")
    doc = await _ledger_doc(body, admin)
    if doc["type"] != cur["type"]:
        raise HTTPException(400, "Type cannot be changed. Void this entry and add a new one.")
    doc["application_id"] = cur.get("application_id")  # links made by the system stay
    history = {"at": now_iso(), "by": admin.get("name") or admin.get("email"),
               "before": {k: cur.get(k) for k in doc}}
    await db.ledger.update_one({"id": eid}, {"$set": {**doc, "updated_at": now_iso()}, "$push": {"history": history}})
    await audit(admin, "ledger.update", eid, {"voucher": cur.get("voucher_no"),
                                              "amount_before": cur.get("amount"), "amount_after": doc["amount"]})
    return await db.ledger.find_one({"id": eid}, {"_id": 0})


@api.post("/admin/ledger/{eid}/void")
async def admin_ledger_void(eid: str, body: LedgerVoidReq, admin: dict = Depends(require_admin)):
    """Entries are never deleted (keeps the books auditable); voiding removes them from totals."""
    cur = await db.ledger.find_one({"id": eid}, {"_id": 0})
    if not cur:
        raise HTTPException(404, "Entry not found")
    if cur.get("voided"):
        return cur
    await db.ledger.update_one({"id": eid}, {"$set": {
        "voided": True, "void_reason": body.reason.strip(), "voided_at": now_iso(),
        "voided_by": admin.get("name") or admin.get("email")}})
    await audit(admin, "ledger.void", eid, {"voucher": cur.get("voucher_no"), "reason": body.reason.strip()})
    return await db.ledger.find_one({"id": eid}, {"_id": 0})


# ---------------- Admin: offline fee collection & refunds ----------------
class OfflinePaymentReq(BaseModel):
    method: Literal["cash", "upi", "bank", "cheque", "card", "other"] = "cash"
    amount: Optional[float] = Field(None, gt=0, le=10_000_000)   # rupees; default = application fee
    date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    reference: str = Field("", max_length=120)
    notes: str = Field("", max_length=1000)


class RefundReq(BaseModel):
    amount: Optional[float] = Field(None, gt=0, le=10_000_000)
    method: Literal["cash", "upi", "bank", "cheque", "card", "razorpay", "other"] = "bank"
    reference: str = Field("", max_length=120)
    reason: str = Field(..., min_length=3, max_length=500)
    date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")


@api.get("/admin/fees/pending")
async def admin_pending_fees(admin: dict = Depends(require_admin), q: Optional[str] = None):
    """Submitted applications whose fee is not paid yet (for recording cash/UPI payments)."""
    query: dict = {"is_draft": False, "payment_status": "pending"}
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"full_name": rx}, {"phone": rx}, {"email": rx}, {"event_title": rx}, {"city": rx}]
    items = await db.applications.find(query, {"_id": 0, "id": 1, "full_name": 1, "phone": 1, "email": 1,
                                               "event_title": 1, "event_id": 1, "fee": 1, "city": 1,
                                               "created_at": 1}).sort("created_at", -1).to_list(500)
    return {"items": items, "total_paise": sum(int(i.get("fee", 0)) for i in items)}


@api.post("/admin/applications/{app_id}/mark-paid")
async def admin_mark_paid_offline(app_id: str, body: OfflinePaymentReq, admin: dict = Depends(require_admin)):
    appd = await db.applications.find_one({"id": app_id}, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0})
    if not appd or appd.get("is_draft"):
        raise HTTPException(404, "Application not found")
    if appd.get("payment_status") == "paid":
        raise HTTPException(400, "This application is already paid")
    amount = _to_paise(body.amount) if body.amount else int(appd.get("fee", 0))
    if amount <= 0:
        raise HTTPException(400, "Enter the amount received")
    ref = body.reference.strip() or f"{body.method}-{secrets.token_hex(4)}"
    order_id = f"offline_{uuid.uuid4().hex[:16]}"
    await db.payments.insert_one({
        "id": str(uuid.uuid4()), "application_id": app_id, "user_id": appd["user_id"], "order_id": order_id,
        "amount": amount, "status": "created", "method": body.method, "created_at": now_iso(),
        "recorded_by": admin.get("name") or admin.get("email"),
    })
    await _mark_paid({**appd, "fee": amount}, order_id, ref, "offline")
    entry = await _ledger_insert({
        "type": "income", "amount": amount, "date": body.date or now_iso()[:10], "category": "Registration fee",
        "method": body.method, "party": appd.get("full_name", ""), "reference": ref,
        "notes": body.notes.strip() or "Fee received offline", "event_id": appd.get("event_id"),
        "event_title": appd.get("event_title", ""), "application_id": app_id,
    }, admin, source="offline_fee")
    await audit(admin, "application.mark_paid", app_id, {"amount": amount, "method": body.method,
                                                         "voucher": entry["voucher_no"]})
    return {"ok": True, "voucher_no": entry["voucher_no"]}


@api.post("/admin/applications/{app_id}/refund")
async def admin_refund(app_id: str, body: RefundReq, admin: dict = Depends(require_admin)):
    """Records a refund in the books. Online refunds are sent from the Razorpay dashboard."""
    appd = await db.applications.find_one({"id": app_id}, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0})
    if not appd:
        raise HTTPException(404, "Application not found")
    if appd.get("payment_status") != "paid":
        raise HTTPException(400, "Only a paid application can be refunded")
    paid = int(appd.get("fee", 0))
    pay = await db.payments.find_one({"application_id": app_id, "status": "paid"}, {"_id": 0})
    if pay:
        paid = int(pay.get("amount", paid))
    amount = _to_paise(body.amount) if body.amount else paid
    if amount > paid:
        raise HTTPException(400, "Refund cannot be more than the amount paid")
    entry = await _ledger_insert({
        "type": "refund", "amount": amount, "date": body.date or now_iso()[:10], "category": "Fee refund",
        "method": body.method, "party": appd.get("full_name", ""), "reference": body.reference.strip(),
        "notes": body.reason.strip(), "event_id": appd.get("event_id"), "event_title": appd.get("event_title", ""),
        "application_id": app_id,
    }, admin, source="refund")
    full = amount >= paid
    await db.applications.update_one({"id": app_id}, {
        "$set": {"payment_status": "refunded" if full else "paid", "refunded_paise": amount, "updated_at": now_iso()},
        "$push": {"timeline": {"step": "refunded", "at": now_iso(), "note": f"Refund of ₹{amount/100:.0f} processed"}}})
    if pay and full:
        await db.payments.update_one({"id": pay["id"]}, {"$set": {"status": "refunded", "refunded_at": now_iso()}})
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": appd["user_id"], "title": "Refund processed",
        "body": f"A refund of ₹{amount/100:.0f} for {appd.get('event_title')} has been processed.",
        "type": "payment", "read": False, "created_at": now_iso(),
    })
    await audit(admin, "application.refund", app_id, {"amount": amount, "method": body.method,
                                                      "voucher": entry["voucher_no"]})
    return {"ok": True, "voucher_no": entry["voucher_no"], "full_refund": full}


# ---------------- Admin: judging overview ----------------
@api.get("/admin/judging")
async def admin_judging(admin: dict = Depends(require_admin), event_id: Optional[str] = None):
    query: dict = {"is_draft": False, "status": {"$in": ["under_review", "shortlisted", "selected"]}}
    if event_id:
        query["event_id"] = event_id
    items = await db.applications.find(query, {"_id": 0, "id": 1, "full_name": 1, "city": 1, "event_title": 1,
                                               "event_id": 1, "status": 1, "judge_scores": 1, "photos": {"$slice": 1}}
                                       ).to_list(1000)
    judges = await db.users.find({"role": "judge"}, {"_id": 0, "id": 1, "name": 1, "email": 1}).to_list(200)
    for it in items:
        # latest score per judge counts
        latest: dict = {}
        for sc in it.get("judge_scores") or []:
            latest[sc.get("judge_id")] = sc
        scores = list(latest.values())
        it["judge_scores"] = sorted(scores, key=lambda x: x.get("at", ""), reverse=True)
        it["score_count"] = len(scores)
        it["avg_score"] = round(sum(x.get("score", 0) for x in scores) / len(scores), 1) if scores else None
        it["photo"] = (it.pop("photos", None) or [None])[0]
    items.sort(key=lambda x: (x["avg_score"] is None, -(x["avg_score"] or 0)))
    return {"items": items, "judges": judges}


# ---------------- Admin: audit log ----------------
@api.get("/admin/audit-log")
async def admin_audit_log(admin: dict = Depends(require_admin), action: Optional[str] = None,
                          q: Optional[str] = None, skip: int = 0, limit: int = 100):
    query: dict = {}
    if action:
        query["action"] = {"$regex": "^" + re.escape(action)}
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"admin_name": rx}, {"target": rx}, {"action": rx}]
    limit = max(1, min(limit, 500))
    total = await db.audit_log.count_documents(query)
    items = await db.audit_log.find(query, {"_id": 0}).sort("at", -1).skip(max(0, skip)).limit(limit).to_list(limit)
    return {"items": items, "total": total}


# ---------------- Site Settings (Sambita / Reality Show / Star Achievements) ----------------
DEFAULT_SETTINGS = {
    "sambita_video_url": "https://www.youtube.com/watch?v=NLKmt8J_QZg",
    "sambita_photo": "https://customer-assets.emergentagent.com/job_glamour-audition/artifacts/yo98546z_hom-abt.jpg",
    "reality_show_url": "https://www.aleeclub.net/video-gallery.php",
    "whatsapp_number": "919811126746",
    # Shown in the app and on the web (privacy policy, terms, profile). Admin can change it.
    "support_email": "alee_club97@yahoo.co.in",
    "whatsapp_message": "Hi, I want to know more about Alee Club Miss & Mr Teen India.",
    "contact_phone": "+91-9811126746",
    "office_address": "Delhi NCR, India",
    "instagram_url": "",
    "youtube_url": "",
    "facebook_url": "",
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
    contact_phone: Optional[str] = Field(None, max_length=30)
    office_address: Optional[str] = Field(None, max_length=300)
    instagram_url: Optional[str] = Field(None, max_length=300)
    youtube_url: Optional[str] = Field(None, max_length=300)
    facebook_url: Optional[str] = Field(None, max_length=300)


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
    if "whatsapp_number" in upd:
        digits = re.sub(r"\D", "", upd["whatsapp_number"])
        if len(digits) == 10:
            digits = "91" + digits
        if not 11 <= len(digits) <= 15:
            raise HTTPException(400, "WhatsApp number should include the country code, e.g. 919811126746")
        upd["whatsapp_number"] = digits
    for k in ("instagram_url", "youtube_url", "facebook_url"):
        if upd.get(k) and not upd[k].startswith("https://"):
            raise HTTPException(400, f"{k.replace('_', ' ')} must start with https://")
    if upd:
        await db.settings.update_one({"_id": "site"}, {"$set": upd}, upsert=True)
        await audit(user, "settings.update", "site", {"fields": sorted(upd.keys())})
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


# ======================================================================================
# Audition platform: rounds & audition slots, event updates, free fan voting, results,
# star stories, home banners, scheduled campaigns and push notifications.
# Everything here is additive: no existing endpoint changes shape.
# ======================================================================================
from fastapi.responses import Response  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))

# ---- Push notifications (optional; nothing is sent until configured) ----
# Android: Firebase Cloud Messaging HTTP v1. Put the Firebase service-account JSON on the server and
#          point FCM_SERVICE_ACCOUNT_FILE at it (or paste the JSON into FCM_SERVICE_ACCOUNT_JSON).
# iOS:     Apple Push Notification service with a .p8 key: APNS_KEY_FILE, APNS_KEY_ID, APNS_TEAM_ID,
#          APNS_TOPIC (bundle id, default net.aleeclub.app). Needs the `h2` package.
FCM_SERVICE_ACCOUNT_FILE = os.environ.get('FCM_SERVICE_ACCOUNT_FILE', '').strip()
FCM_SERVICE_ACCOUNT_JSON = os.environ.get('FCM_SERVICE_ACCOUNT_JSON', '').strip()
APNS_KEY_FILE = os.environ.get('APNS_KEY_FILE', '').strip()
APNS_KEY_ID = os.environ.get('APNS_KEY_ID', '').strip()
APNS_TEAM_ID = os.environ.get('APNS_TEAM_ID', '').strip()
APNS_TOPIC = os.environ.get('APNS_TOPIC', 'net.aleeclub.app').strip()
APNS_SANDBOX = _env_bool('APNS_SANDBOX', False)
SCHEDULER_ENABLED = _env_bool('SCHEDULER_ENABLED', True)

_fcm_cache: dict = {}


def _fcm_account() -> Optional[dict]:
    import json as _json
    if _fcm_cache.get("account") is not None:
        return _fcm_cache["account"] or None
    acc = {}
    try:
        if FCM_SERVICE_ACCOUNT_JSON:
            acc = _json.loads(FCM_SERVICE_ACCOUNT_JSON)
        elif FCM_SERVICE_ACCOUNT_FILE:
            with open(FCM_SERVICE_ACCOUNT_FILE) as f:
                acc = _json.load(f)
    except Exception as e:
        logger.warning(f"FCM service account unreadable: {e}")
        acc = {}
    _fcm_cache["account"] = acc
    return acc or None


def push_enabled() -> dict:
    return {"android": bool(_fcm_account()), "ios": bool(APNS_KEY_FILE and APNS_KEY_ID and APNS_TEAM_ID)}


async def _fcm_token(http) -> Optional[str]:
    acc = _fcm_account()
    if not acc:
        return None
    if _fcm_cache.get("token") and _fcm_cache.get("exp", 0) > time.time() + 60:
        return _fcm_cache["token"]
    now = int(time.time())
    assertion = jwt.encode({
        "iss": acc["client_email"], "scope": "https://www.googleapis.com/auth/firebase.messaging",
        "aud": "https://oauth2.googleapis.com/token", "iat": now, "exp": now + 3600,
    }, acc["private_key"], algorithm="RS256")
    r = await http.post("https://oauth2.googleapis.com/token", data={
        "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
    if r.status_code != 200:
        logger.warning(f"FCM auth failed: {r.status_code} {r.text[:200]}")
        return None
    _fcm_cache["token"] = r.json()["access_token"]
    _fcm_cache["exp"] = now + int(r.json().get("expires_in", 3600))
    return _fcm_cache["token"]


def _apns_jwt() -> Optional[str]:
    if not (APNS_KEY_FILE and APNS_KEY_ID and APNS_TEAM_ID):
        return None
    if _fcm_cache.get("apns") and _fcm_cache.get("apns_at", 0) > time.time() - 3000:
        return _fcm_cache["apns"]
    try:
        with open(APNS_KEY_FILE) as f:
            key = f.read()
        tok = jwt.encode({"iss": APNS_TEAM_ID, "iat": int(time.time())}, key, algorithm="ES256",
                         headers={"kid": APNS_KEY_ID})
    except Exception as e:
        logger.warning(f"APNs key unreadable: {e}")
        return None
    _fcm_cache["apns"], _fcm_cache["apns_at"] = tok, time.time()
    return tok


async def send_push(user_ids: list, title: str, body: str, data: Optional[dict] = None) -> int:
    """Best-effort push to every registered device of these users. Returns devices reached."""
    cfg = push_enabled()
    if not (cfg["android"] or cfg["ios"]) or not user_ids:
        return 0
    import httpx
    data = {k: str(v) for k, v in (data or {}).items() if v is not None}
    tokens = await db.push_tokens.find({"user_id": {"$in": list(user_ids)}}, {"_id": 0}).to_list(200000)
    sent = 0
    dead: list = []
    sem = asyncio.Semaphore(20)
    async with httpx.AsyncClient(timeout=15) as http:
        fcm = await _fcm_token(http) if cfg["android"] else None
        project = (_fcm_account() or {}).get("project_id")

        async def one_fcm(t):
            nonlocal sent
            async with sem:
                r = await http.post(
                    f"https://fcm.googleapis.com/v1/projects/{project}/messages:send",
                    headers={"Authorization": f"Bearer {fcm}"},
                    json={"message": {"token": t["token"], "notification": {"title": title, "body": body[:400]},
                                      "data": data, "android": {"priority": "high",
                                                                "notification": {"channel_id": "default"}}}})
                if r.status_code == 200:
                    sent += 1
                elif r.status_code in (400, 404) and ("UNREGISTERED" in r.text or "INVALID_ARGUMENT" in r.text):
                    dead.append(t["token"])

        tasks = [one_fcm(t) for t in tokens if t.get("platform") == "android" and fcm]
        await asyncio.gather(*tasks, return_exceptions=True)

    ios_tokens = [t for t in tokens if t.get("platform") == "ios"]
    if ios_tokens and cfg["ios"]:
        try:
            import httpx
            auth = _apns_jwt()
            host = "https://api.sandbox.push.apple.com" if APNS_SANDBOX else "https://api.push.apple.com"
            async with httpx.AsyncClient(http2=True, timeout=15) as h2c:
                async def one_apns(t):
                    nonlocal sent
                    async with sem:
                        r = await h2c.post(f"{host}/3/device/{t['token']}", headers={
                            "authorization": f"bearer {auth}", "apns-topic": APNS_TOPIC, "apns-push-type": "alert"},
                            json={"aps": {"alert": {"title": title, "body": body[:400]}, "sound": "default"}, **data})
                        if r.status_code == 200:
                            sent += 1
                        elif r.status_code == 410 or "BadDeviceToken" in r.text:
                            dead.append(t["token"])
                await asyncio.gather(*[one_apns(t) for t in ios_tokens], return_exceptions=True)
        except Exception as e:  # e.g. h2 not installed
            logger.warning(f"APNs send failed: {e}")
    if dead:
        await db.push_tokens.delete_many({"token": {"$in": dead}})
    return sent


async def notify_users(user_ids, title: str, body: str, *, type_: str = "announcement", link: str = "",
                       application_id: Optional[str] = None, push: bool = True) -> int:
    """In-app notification for each user (+ phone push in the background). Returns users notified."""
    uids = sorted({u for u in user_ids if u})
    if not uids:
        return 0
    docs = [{"id": str(uuid.uuid4()), "user_id": uid, "title": title, "body": body, "type": type_,
             "link": link, "application_id": application_id, "read": False, "created_at": now_iso()}
            for uid in uids]
    for i in range(0, len(docs), 1000):
        await db.notifications.insert_many(docs[i:i + 1000])
    if push:
        asyncio.create_task(_safe_push(uids, title, body, {"link": link or ""}))
    return len(uids)


async def _safe_push(uids, title, body, data):
    try:
        await send_push(uids, title, body, data)
    except Exception as e:
        logger.warning(f"push failed: {e}")


class PushTokenReq(BaseModel):
    token: str = Field(..., min_length=10, max_length=400)
    platform: Literal["android", "ios"]


@api.post("/users/me/push-token")
async def register_push_token(body: PushTokenReq, user: dict = Depends(get_current_user)):
    await db.push_tokens.update_one({"token": body.token}, {"$set": {
        "token": body.token, "platform": body.platform, "user_id": user["id"], "updated_at": now_iso()}}, upsert=True)
    return {"ok": True}


@api.post("/users/me/push-token/remove")
async def remove_push_token(body: PushTokenReq, user: dict = Depends(get_current_user)):
    await db.push_tokens.delete_one({"token": body.token, "user_id": user["id"]})
    return {"ok": True}


class NotifyPrefsReq(BaseModel):
    notify_promotions: bool


@api.put("/users/me/notification-prefs")
async def update_notify_prefs(body: NotifyPrefsReq, user: dict = Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"notify_promotions": body.notify_promotions}})
    return {"ok": True, "notify_promotions": body.notify_promotions}


# ---- helpers ----
def _norm_dt(value: Optional[str], field: str = "date") -> str:
    """Parse an ISO date/time from the client and return it as a UTC ISO string ('' if empty)."""
    v = (value or "").strip()
    if not v:
        return ""
    try:
        d = datetime.fromisoformat(v.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(400, f"Invalid {field}. Use a date like 2027-01-31T18:00")
    if d.tzinfo is None:
        d = d.replace(tzinfo=IST)  # times typed without a zone are Indian time
    return d.astimezone(timezone.utc).isoformat()


async def optional_user(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> Optional[dict]:
    if not creds or not creds.credentials:
        return None
    try:
        return await get_current_user(creds)
    except HTTPException:
        return None


async def save_media(data_uri: str) -> str:
    """Store an uploaded image (data URI or bare base64) and return its public path /api/media/<id>."""
    if not data_uri:
        return ""
    if data_uri.startswith("http://") or data_uri.startswith("https://") or data_uri.startswith("/api/media/"):
        return data_uri
    _check_photo(data_uri)
    mime = "image/jpeg"
    raw = data_uri
    m = re.match(r"^data:([\w/+.-]+);base64,(.*)$", data_uri, re.S)
    if m:
        mime, raw = m.group(1), m.group(2)
    if not mime.startswith("image/"):
        raise HTTPException(400, "Only images can be uploaded")
    try:
        base64.b64decode(raw, validate=False)
    except Exception:
        raise HTTPException(400, "Image could not be read")
    mid = uuid.uuid4().hex
    await db.media.insert_one({"id": mid, "mime": mime, "data": raw, "created_at": now_iso()})
    return f"/api/media/{mid}"


@api.get("/media/{mid}")
async def get_media(mid: str):
    doc = await db.media.find_one({"id": mid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    return Response(content=base64.b64decode(doc["data"]), media_type=doc.get("mime", "image/jpeg"),
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})


class MediaReq(BaseModel):
    data: str


@api.post("/admin/media")
async def admin_upload_media(body: MediaReq, admin: dict = Depends(require_admin)):
    return {"url": await save_media(body.data)}


def reg_number(app_id: str) -> str:
    return f"ALEE-{str(app_id)[:8].upper()}"


async def _candidate_photo(appd: dict) -> str:
    """Public photo for a candidate: first application photo, else the profile photo (stored once)."""
    if appd.get("public_photo_url"):
        return appd["public_photo_url"]
    full = await db.applications.find_one({"id": appd["id"]}, {"_id": 0, "photos": {"$slice": 1}, "user_id": 1})
    src = ((full or {}).get("photos") or [None])[0]
    if not src:
        u = await db.users.find_one({"id": (full or appd).get("user_id")}, {"_id": 0, "profile_photo": 1})
        src = (u or {}).get("profile_photo") or ""
    url = ""
    if src:
        try:
            url = await save_media(src)
        except HTTPException:
            url = ""
    if url:
        await db.applications.update_one({"id": appd["id"]}, {"$set": {"public_photo_url": url}})
    return url


def _can_show_publicly(appd: dict) -> bool:
    """A candidate appears in public voting/results only with consent (and a guardian's for minors)."""
    if not appd.get("public_consent"):
        return False
    if (appd.get("age") or 0) < 18 and not appd.get("guardian_consent"):
        return False
    return True


# ---------------- Rounds, audition slots and the candidate's journey ----------------
DEFAULT_ROUNDS = [
    {"key": "registration", "name": "Registration", "kind": "registration"},
    {"key": "screening", "name": "Online Screening", "kind": "screening"},
    {"key": "audition", "name": "City Audition", "kind": "audition"},
    {"key": "semi_final", "name": "Semi-Final", "kind": "semi_final"},
    {"key": "grand_finale", "name": "Grand Finale", "kind": "final"},
]


class RoundItem(BaseModel):
    key: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=80)
    kind: Literal["registration", "screening", "audition", "workshop", "semi_final", "final", "other"] = "other"
    date: Optional[str] = ""
    reporting_time: Optional[str] = Field("", max_length=40)
    venue: Optional[str] = Field("", max_length=300)
    city: Optional[str] = Field("", max_length=80)
    notes: Optional[str] = Field("", max_length=1000)


class RoundsReq(BaseModel):
    rounds: List[RoundItem]


def _event_rounds(ev: dict) -> list:
    rounds = ev.get("rounds") or []
    return rounds if rounds else [dict(r) for r in DEFAULT_ROUNDS]


def _round_index(rounds: list, key: Optional[str]) -> int:
    for i, r in enumerate(rounds):
        if r.get("key") == key:
            return i
    return 0


@api.put("/admin/events/{event_id}/rounds")
async def admin_set_rounds(event_id: str, body: RoundsReq, admin: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "id": 1, "title": 1})
    if not ev:
        raise HTTPException(404, "Event not found")
    if not body.rounds or len(body.rounds) > 12:
        raise HTTPException(400, "Add between 1 and 12 rounds")
    rounds, seen = [], set()
    for r in body.rounds:
        d = r.dict()
        key = re.sub(r"[^a-z0-9_]", "", (d.get("key") or d["name"]).lower().replace(" ", "_").replace("-", "_"))[:40] or uuid.uuid4().hex[:6]
        while key in seen:
            key += "_2"
        seen.add(key)
        d["key"] = key
        rounds.append(d)
    await db.events.update_one({"id": event_id}, {"$set": {"rounds": rounds}})
    await audit(admin, "event.rounds", event_id, {"title": ev.get("title"), "rounds": [r["name"] for r in rounds]})
    return {"rounds": rounds}


@api.get("/admin/events/{event_id}/pipeline")
async def admin_pipeline(event_id: str, admin: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "banner_image": 0})
    if not ev:
        raise HTTPException(404, "Event not found")
    rounds = _event_rounds(ev)
    apps = await db.applications.find(
        {"event_id": event_id, "is_draft": False},
        {"_id": 0, "photos": 0, "videos": 0, "id_document": 0}).sort("created_at", 1).to_list(5000)
    counts = {r["key"]: 0 for r in rounds}
    for a in apps:
        a["round_key"] = a.get("round_key") or rounds[0]["key"]
        a["reg_no"] = reg_number(a["id"])
        counts[a["round_key"]] = counts.get(a["round_key"], 0) + 1
    return {"event": ev, "rounds": rounds, "counts": counts, "applications": apps}


class MoveReq(BaseModel):
    application_ids: List[str] = Field(..., min_length=1, max_length=2000)
    round_key: Optional[str] = None
    status: Optional[Literal["applied", "under_review", "shortlisted", "selected", "rejected"]] = None
    note: Optional[str] = Field("", max_length=500)
    notify: bool = True


@api.post("/admin/events/{event_id}/move")
async def admin_move_candidates(event_id: str, body: MoveReq, admin: dict = Depends(require_admin)):
    """Advance (or stop) many candidates at once: set their round and/or status and tell them."""
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "title": 1, "rounds": 1})
    if not ev:
        raise HTTPException(404, "Event not found")
    rounds = _event_rounds(ev)
    rnd = None
    if body.round_key:
        rnd = next((r for r in rounds if r["key"] == body.round_key), None)
        if not rnd:
            raise HTTPException(400, "Unknown round")
    if not rnd and not body.status:
        raise HTTPException(400, "Choose a round or a status")
    apps = await db.applications.find({"id": {"$in": body.application_ids}, "event_id": event_id},
                                      {"_id": 0, "id": 1, "user_id": 1, "full_name": 1}).to_list(5000)
    upd: dict = {"updated_at": now_iso()}
    if rnd:
        upd["round_key"] = rnd["key"]
    if body.status:
        upd["status"] = body.status
    if body.status == "rejected":
        title, msg = "Audition update", body.note or f"Thank you for taking part in {ev['title']}. You have not been selected for the next round this time."
    elif rnd:
        title = f"You're through to {rnd['name']}! 🎉"
        msg = body.note or f"Congratulations! You have moved to {rnd['name']} of {ev['title']}. Open the app for your audition details."
    else:
        title, msg = "Audition update", body.note or f"Your status for {ev['title']} is now {body.status.replace('_', ' ')}."
    entry = {"step": body.status or (rnd or {}).get("key"), "round": (rnd or {}).get("name"), "at": now_iso(), "note": msg}
    await db.applications.update_many({"id": {"$in": [a["id"] for a in apps]}}, {"$set": upd, "$push": {"timeline": entry}})
    if body.notify:
        for a in apps:
            await notify_users([a["user_id"]], title, msg, type_="status", link=f"/track/{a['id']}", application_id=a["id"])
    await audit(admin, "candidates.move", event_id, {"count": len(apps), "round": (rnd or {}).get("name"), "status": body.status})
    return {"updated": len(apps)}


class SlotReq(BaseModel):
    application_ids: List[str] = Field(..., min_length=1, max_length=2000)
    round_key: Optional[str] = None
    date: str
    start_time: str = Field("10:00", max_length=5)  # HH:MM, first reporting time
    interval_minutes: int = Field(0, ge=0, le=240)  # 0 = everybody reports at start_time
    venue: str = Field(..., min_length=2, max_length=300)
    city: Optional[str] = Field("", max_length=80)
    notes: Optional[str] = Field("", max_length=1000)
    notify: bool = True


@api.post("/admin/events/{event_id}/slots")
async def admin_assign_slots(event_id: str, body: SlotReq, admin: dict = Depends(require_admin)):
    """Give candidates an audition call: date, reporting time, venue and a roll number."""
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "title": 1, "city": 1, "rounds": 1, "roll_counter": 1})
    if not ev:
        raise HTTPException(404, "Event not found")
    if not re.fullmatch(r"\d{1,2}:\d{2}", body.start_time):
        raise HTTPException(400, "Time must look like 10:30")
    rounds = _event_rounds(ev)
    rnd = next((r for r in rounds if r["key"] == body.round_key), None) if body.round_key else None
    apps = await db.applications.find({"id": {"$in": body.application_ids}, "event_id": event_id},
                                      {"_id": 0, "id": 1, "user_id": 1, "roll_no": 1, "full_name": 1}
                                      ).sort("created_at", 1).to_list(5000)
    h, m = [int(x) for x in body.start_time.split(":")]
    base = h * 60 + m
    prefix = re.sub(r"[^A-Z]", "", (body.city or ev.get("city") or "AL").upper())[:3] or "AL"
    counter = int(ev.get("roll_counter") or 0)
    for i, a in enumerate(apps):
        mins = base + i * body.interval_minutes
        t = f"{(mins // 60) % 24:02d}:{mins % 60:02d}"
        roll = a.get("roll_no")
        if not roll:
            counter += 1
            roll = f"{prefix}-{counter:04d}"
        slot = {"round_key": (rnd or {}).get("key"), "round_name": (rnd or {}).get("name", "Audition"),
                "date": body.date[:10], "time": t, "venue": body.venue.strip(), "city": (body.city or ev.get("city") or "").strip(),
                "notes": (body.notes or "").strip(), "assigned_at": now_iso()}
        upd = {"slot": slot, "roll_no": roll, "updated_at": now_iso()}
        if rnd:
            upd["round_key"] = rnd["key"]
        await db.applications.update_one({"id": a["id"]}, {"$set": upd, "$push": {"timeline": {
            "step": "slot", "round": slot["round_name"], "at": now_iso(),
            "note": f"{slot['round_name']} on {slot['date']} at {t}, {slot['venue']}"}}})
        if body.notify:
            await notify_users([a["user_id"]], f"Your {slot['round_name']} call letter is ready",
                               f"Report on {slot['date']} at {t} — {slot['venue']}. Roll no. {roll}.",
                               type_="status", link=f"/track/{a['id']}", application_id=a["id"])
    await db.events.update_one({"id": event_id}, {"$set": {"roll_counter": counter}})
    await audit(admin, "candidates.slots", event_id, {"count": len(apps), "date": body.date, "venue": body.venue})
    return {"updated": len(apps)}


@api.get("/applications/{app_id}/journey")
async def application_journey(app_id: str, user: dict = Depends(get_current_user)):
    """Everything the candidate's tracking screen needs in one call."""
    appd = await db.applications.find_one({"id": app_id}, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0})
    if not appd:
        raise HTTPException(404, "Application not found")
    if appd["user_id"] != user["id"] and user.get("role") != "admin":
        raise HTTPException(403, "Forbidden")
    ev = await db.events.find_one({"id": appd["event_id"]}, {"_id": 0, "banner_image": 0}) or {}
    rounds = _event_rounds(ev) if ev else [dict(r) for r in DEFAULT_ROUNDS]
    cur = _round_index(rounds, appd.get("round_key"))
    stopped = appd.get("status") == "rejected"
    for i, r in enumerate(rounds):
        r["state"] = "done" if i < cur else ("stopped" if stopped and i == cur else ("current" if i == cur else "upcoming"))
    updates = await db.event_updates.find({"event_id": appd["event_id"]}, {"_id": 0}).sort("created_at", -1).to_list(30)
    polls = await db.polls.find({"status": {"$in": ["live", "closed"]}, "candidates.application_id": app_id},
                                {"_id": 0, "id": 1, "title": 1, "status": 1, "ends_at": 1, "starts_at": 1}).to_list(10)
    results = await db.results.find({"status": "published", "winners.application_id": app_id},
                                    {"_id": 0, "id": 1, "title": 1, "winners": 1}).to_list(10)
    my_titles = [{"result_id": r["id"], "result": r["title"], "title": w.get("title")}
                 for r in results for w in r.get("winners", []) if w.get("application_id") == app_id]
    return {
        "application": {**appd, "reg_no": reg_number(appd["id"])},
        "event": ev, "rounds": rounds, "current_round": rounds[cur] if rounds else None,
        "updates": updates, "polls": polls, "titles": my_titles,
    }


class PublicConsentReq(BaseModel):
    public_consent: bool
    stage_name: Optional[str] = Field("", max_length=60)


@api.put("/applications/{app_id}/public-consent")
async def set_public_consent(app_id: str, body: PublicConsentReq, user: dict = Depends(get_current_user)):
    appd = await db.applications.find_one({"id": app_id}, {"_id": 0, "user_id": 1})
    if not appd or appd["user_id"] != user["id"]:
        raise HTTPException(404, "Application not found")
    await db.applications.update_one({"id": app_id}, {"$set": {
        "public_consent": body.public_consent, "stage_name": (body.stage_name or "").strip(),
        "public_consent_at": now_iso()}})
    if not body.public_consent:  # withdrawing consent removes them from public polls straight away
        await db.polls.update_many({"candidates.application_id": app_id},
                                   {"$pull": {"candidates": {"application_id": app_id}}})
    return {"ok": True}


# ---------------- Event updates (audition announcements) ----------------
class EventUpdateReq(BaseModel):
    title: str = Field(..., min_length=1, max_length=140)
    body: str = Field(..., min_length=1, max_length=3000)
    pinned: bool = False
    notify: bool = True


@api.get("/events/{event_id}/updates")
async def event_updates(event_id: str):
    return await db.event_updates.find({"event_id": event_id}, {"_id": 0}).sort([("pinned", -1), ("created_at", -1)]).to_list(50)


@api.post("/admin/events/{event_id}/updates")
async def admin_post_event_update(event_id: str, body: EventUpdateReq, admin: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "title": 1})
    if not ev:
        raise HTTPException(404, "Event not found")
    doc = {"id": str(uuid.uuid4()), "event_id": event_id, "event_title": ev["title"], "title": body.title.strip(),
           "body": body.body.strip(), "pinned": body.pinned, "created_at": now_iso(), "by": admin.get("name")}
    await db.event_updates.insert_one(dict(doc))
    sent = 0
    if body.notify:
        uids = await db.applications.distinct("user_id", {"event_id": event_id, "is_draft": False})
        sent = await notify_users(uids, f"{ev['title']}: {doc['title']}", doc["body"], type_="update", link=f"/event/{event_id}")
    await audit(admin, "event.update_post", event_id, {"title": doc["title"], "notified": sent})
    return {**doc, "notified": sent}


@api.delete("/admin/event-updates/{uid}")
async def admin_delete_event_update(uid: str, admin: dict = Depends(require_admin)):
    await db.event_updates.delete_one({"id": uid})
    await audit(admin, "event.update_delete", uid)
    return {"ok": True}


# ---------------- Fan voting (always free) ----------------
# Votes can never be bought: no payment is linked to voting anywhere. One account = one vote per
# poll (or per day for daily polls). Minors appear only with a guardian's consent.
class PollCandidate(BaseModel):
    id: Optional[str] = None
    application_id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=80)
    city: Optional[str] = Field("", max_length=80)
    photo_url: Optional[str] = ""
    bio: Optional[str] = Field("", max_length=400)


class PollReq(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    description: Optional[str] = Field("", max_length=2000)
    event_id: Optional[str] = None
    status: Literal["draft", "live", "closed"] = "draft"
    starts_at: Optional[str] = ""
    ends_at: Optional[str] = ""
    vote_limit: Literal["once", "daily"] = "daily"
    show_counts: bool = False
    results_public: bool = True
    candidates: List[PollCandidate] = []


def _poll_state(p: dict) -> str:
    if p.get("status") != "live":
        return p.get("status", "draft")
    now = now_iso()
    if p.get("starts_at") and now < p["starts_at"]:
        return "upcoming"
    if p.get("ends_at") and now > p["ends_at"]:
        return "closed"
    return "live"


async def _poll_counts(pid: str) -> dict:
    out: dict = {}
    async for d in db.votes.aggregate([{"$match": {"poll_id": pid}}, {"$group": {"_id": "$candidate_id", "n": {"$sum": 1}}}]):
        out[d["_id"]] = d["n"]
    return out


async def _public_poll(p: dict, user: Optional[dict], with_counts_always: bool = False) -> dict:
    state = _poll_state(p)
    reveal = with_counts_always or p.get("show_counts") or (state == "closed" and p.get("results_public"))
    counts = await _poll_counts(p["id"]) if reveal else {}
    total = sum(counts.values()) if reveal else None
    cands = []
    for c in p.get("candidates", []):
        c = dict(c)
        if reveal:
            c["votes"] = counts.get(c["id"], 0)
        cands.append(c)
    if reveal:
        cands.sort(key=lambda c: -c.get("votes", 0))
    my = None
    if user:
        q = {"poll_id": p["id"], "user_id": user["id"]}
        if p.get("vote_limit") == "daily":
            q["day"] = datetime.now(IST).date().isoformat()
        v = await db.votes.find_one(q, {"_id": 0, "candidate_id": 1})
        my = v["candidate_id"] if v else None
    out = {k: v for k, v in p.items() if k not in ("candidates",)}
    out.update({"state": state, "candidates": cands, "total_votes": total, "my_vote": my,
                "can_vote": state == "live" and my is None})
    return out


@api.get("/polls")
async def list_polls(user: Optional[dict] = Depends(optional_user)):
    items = await db.polls.find({"status": {"$in": ["live", "closed"]}}, {"_id": 0}).sort("created_at", -1).to_list(50)
    out = []
    for p in items:
        pp = await _public_poll(p, user)
        pp["candidates"] = pp["candidates"][:6]
        pp["candidate_count"] = len(p.get("candidates", []))
        out.append(pp)
    order = {"live": 0, "upcoming": 1, "closed": 2}
    out.sort(key=lambda x: order.get(x["state"], 3))
    return out


@api.get("/polls/{pid}")
async def get_poll(pid: str, user: Optional[dict] = Depends(optional_user)):
    p = await db.polls.find_one({"id": pid, "status": {"$in": ["live", "closed"]}}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Voting not found")
    return await _public_poll(p, user)


class VoteReq(BaseModel):
    candidate_id: str


@api.post("/polls/{pid}/vote")
async def cast_vote(pid: str, body: VoteReq, request: Request, user: dict = Depends(get_current_user)):
    rate_limit(f"vote:{client_ip(request)}", 60, 3600)
    p = await db.polls.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Voting not found")
    state = _poll_state(p)
    if state == "upcoming":
        raise HTTPException(400, "Voting has not started yet")
    if state != "live":
        raise HTTPException(400, "Voting is closed")
    cand = next((c for c in p.get("candidates", []) if c["id"] == body.candidate_id), None)
    if not cand:
        raise HTTPException(400, "Candidate not found")
    day = datetime.now(IST).date().isoformat() if p.get("vote_limit") == "daily" else "all"
    key = f"{pid}:{user['id']}:{day}"
    try:
        await db.votes.insert_one({"key": key, "poll_id": pid, "user_id": user["id"], "candidate_id": cand["id"],
                                   "day": day, "ip": client_ip(request), "at": now_iso()})
    except Exception:
        raise HTTPException(400, "You have already voted today. Come back tomorrow!" if day != "all" else "You have already voted in this poll")
    return await _public_poll(p, user)


@api.get("/admin/polls")
async def admin_polls(admin: dict = Depends(require_admin)):
    items = await db.polls.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    out = []
    for p in items:
        pp = await _public_poll(p, None, with_counts_always=True)
        pp["voters"] = len(await db.votes.distinct("user_id", {"poll_id": p["id"]}))
        out.append(pp)
    return out


async def _clean_candidates(cands: List[PollCandidate], existing: Optional[list] = None) -> list:
    out = []
    for c in cands:
        d = c.dict()
        d["id"] = d.get("id") or uuid.uuid4().hex[:10]
        d["photo_url"] = await save_media(d.get("photo_url") or "")
        if d.get("application_id"):
            appd = await db.applications.find_one({"id": d["application_id"]}, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0})
            if not appd:
                raise HTTPException(400, f"Application for {d['name']} not found")
            if not _can_show_publicly(appd):
                raise HTTPException(400, f"{d['name']} has not agreed to appear publicly (guardian consent is needed for under-18s)")
        out.append(d)
    return out


@api.post("/admin/polls")
async def admin_create_poll(body: PollReq, admin: dict = Depends(require_admin)):
    doc = body.dict()
    doc.update({"id": str(uuid.uuid4()), "starts_at": _norm_dt(body.starts_at, "start"), "ends_at": _norm_dt(body.ends_at, "end"),
                "candidates": await _clean_candidates(body.candidates), "created_at": now_iso()})
    if doc["event_id"]:
        ev = await db.events.find_one({"id": doc["event_id"]}, {"_id": 0, "title": 1})
        doc["event_title"] = (ev or {}).get("title", "")
    await db.polls.insert_one(dict(doc))
    await audit(admin, "poll.create", doc["id"], {"title": doc["title"]})
    return doc


@api.put("/admin/polls/{pid}")
async def admin_update_poll(pid: str, body: PollReq, admin: dict = Depends(require_admin)):
    p = await db.polls.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Poll not found")
    upd = body.dict()
    upd.update({"starts_at": _norm_dt(body.starts_at, "start"), "ends_at": _norm_dt(body.ends_at, "end"),
                "candidates": await _clean_candidates(body.candidates), "updated_at": now_iso()})
    if upd["event_id"]:
        ev = await db.events.find_one({"id": upd["event_id"]}, {"_id": 0, "title": 1})
        upd["event_title"] = (ev or {}).get("title", "")
    went_live = p.get("status") != "live" and upd["status"] == "live"
    await db.polls.update_one({"id": pid}, {"$set": upd})
    await audit(admin, "poll.update", pid, {"title": upd["title"], "status": upd["status"]})
    return {**p, **upd, "went_live": went_live}


@api.delete("/admin/polls/{pid}")
async def admin_delete_poll(pid: str, admin: dict = Depends(require_admin)):
    await db.polls.delete_one({"id": pid})
    await db.votes.delete_many({"poll_id": pid})
    await audit(admin, "poll.delete", pid)
    return {"ok": True}


@api.get("/admin/events/{event_id}/public-candidates")
async def admin_public_candidates(event_id: str, round_key: Optional[str] = None, status: Optional[str] = None,
                                  admin: dict = Depends(require_admin)):
    """Candidates of an event who may appear in public voting/results, ready to add to a poll or result."""
    q: dict = {"event_id": event_id, "is_draft": False, "status": {"$ne": "rejected"}}
    if round_key:
        q["round_key"] = round_key
    if status:
        q["status"] = status
    apps = await db.applications.find(q, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0}).to_list(5000)
    out, hidden = [], 0
    for a in apps:
        if not _can_show_publicly(a):
            hidden += 1
            continue
        out.append({"application_id": a["id"], "name": a.get("stage_name") or a.get("full_name"), "city": a.get("city", ""),
                    "photo_url": await _candidate_photo(a), "bio": (a.get("bio") or "")[:400], "status": a.get("status"),
                    "round_key": a.get("round_key")})
    return {"candidates": out, "hidden_without_consent": hidden}


# ---------------- Results ----------------
class Winner(BaseModel):
    title: str = Field(..., min_length=1, max_length=80)  # Winner, 1st Runner-up, People's Choice...
    name: str = Field(..., min_length=1, max_length=80)
    city: Optional[str] = Field("", max_length=80)
    photo_url: Optional[str] = ""
    application_id: Optional[str] = None
    note: Optional[str] = Field("", max_length=300)


class ResultReq(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    event_id: Optional[str] = None
    summary: Optional[str] = Field("", max_length=3000)
    cover_url: Optional[str] = ""
    winners: List[Winner] = []
    status: Literal["draft", "scheduled", "published"] = "draft"
    publish_at: Optional[str] = ""
    notify: Literal["none", "participants", "everyone"] = "participants"


@api.get("/results")
async def list_results():
    return await db.results.find({"status": "published"}, {"_id": 0}).sort("published_at", -1).to_list(100)


@api.get("/results/{rid}")
async def get_result(rid: str):
    r = await db.results.find_one({"id": rid, "status": "published"}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Result not found")
    return r


async def _result_doc(body: ResultReq) -> dict:
    d = body.dict()
    d["publish_at"] = _norm_dt(body.publish_at, "publish time")
    if d["status"] == "scheduled" and not d["publish_at"]:
        raise HTTPException(400, "Pick a date and time to publish")
    d["cover_url"] = await save_media(d.get("cover_url") or "")
    winners = []
    for w in body.winners:
        wd = w.dict()
        if wd.get("application_id"):
            appd = await db.applications.find_one({"id": wd["application_id"]}, {"_id": 0, "photos": 0, "videos": 0, "id_document": 0})
            if appd and not _can_show_publicly(appd):
                raise HTTPException(400, f"{wd['name']} has not agreed to appear publicly (guardian consent is needed for under-18s)")
            if appd and not wd.get("photo_url"):
                wd["photo_url"] = await _candidate_photo(appd)
        wd["photo_url"] = await save_media(wd.get("photo_url") or "")
        winners.append(wd)
    d["winners"] = winners
    if d.get("event_id"):
        ev = await db.events.find_one({"id": d["event_id"]}, {"_id": 0, "title": 1})
        d["event_title"] = (ev or {}).get("title", "")
    return d


async def _publish_result(rid: str) -> None:
    r = await db.results.find_one({"id": rid}, {"_id": 0})
    if not r:
        return
    await db.results.update_one({"id": rid}, {"$set": {"status": "published", "published_at": now_iso()}})
    for w in r.get("winners", []):
        if w.get("application_id"):
            appd = await db.applications.find_one({"id": w["application_id"]}, {"_id": 0, "user_id": 1})
            await db.applications.update_one({"id": w["application_id"]}, {
                "$addToSet": {"result_titles": w["title"]},
                "$push": {"timeline": {"step": "result", "at": now_iso(), "note": f"Result: {w['title']} 🏆"}}})
            if appd:
                await notify_users([appd["user_id"]], f"Congratulations! {w['title']} 🏆",
                                   f"You have been announced {w['title']} in {r['title']}.", type_="result",
                                   link=f"/results/{rid}", application_id=w["application_id"])
    uids: list = []
    if r.get("notify") == "everyone":
        uids = [u["id"] for u in await db.users.find({}, {"_id": 0, "id": 1}).to_list(200000)]
    elif r.get("notify") == "participants" and r.get("event_id"):
        uids = await db.applications.distinct("user_id", {"event_id": r["event_id"], "is_draft": False})
    if uids:
        await notify_users(uids, "Results announced 🏆", f"{r['title']} — see who won.", type_="result", link=f"/results/{rid}")


@api.get("/admin/results")
async def admin_results(admin: dict = Depends(require_admin)):
    return await db.results.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.post("/admin/results")
async def admin_create_result(body: ResultReq, admin: dict = Depends(require_admin)):
    d = await _result_doc(body)
    d.update({"id": str(uuid.uuid4()), "created_at": now_iso()})
    publish_now = d["status"] == "published"
    if publish_now:
        d["status"] = "draft"
    await db.results.insert_one(dict(d))
    if publish_now:
        await _publish_result(d["id"])
    await audit(admin, "result.create", d["id"], {"title": d["title"], "status": body.status})
    return await db.results.find_one({"id": d["id"]}, {"_id": 0})


@api.put("/admin/results/{rid}")
async def admin_update_result(rid: str, body: ResultReq, admin: dict = Depends(require_admin)):
    old = await db.results.find_one({"id": rid}, {"_id": 0})
    if not old:
        raise HTTPException(404, "Result not found")
    d = await _result_doc(body)
    publish_now = d["status"] == "published" and old.get("status") != "published"
    if publish_now:
        d["status"] = old.get("status", "draft")
    d["updated_at"] = now_iso()
    await db.results.update_one({"id": rid}, {"$set": d})
    if publish_now:
        await _publish_result(rid)
    await audit(admin, "result.update", rid, {"title": d["title"], "status": body.status})
    return await db.results.find_one({"id": rid}, {"_id": 0})


@api.delete("/admin/results/{rid}")
async def admin_delete_result(rid: str, admin: dict = Depends(require_admin)):
    await db.results.delete_one({"id": rid})
    await audit(admin, "result.delete", rid)
    return {"ok": True}


# ---------------- Star stories ----------------
class StoryReq(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    headline: str = Field(..., min_length=2, max_length=160)
    achievement: Optional[str] = Field("", max_length=120)  # e.g. Miss Teen India 2024
    photo_url: Optional[str] = ""
    cover_url: Optional[str] = ""
    body: Optional[str] = Field("", max_length=12000)
    video_url: Optional[str] = Field("", max_length=400)
    instagram_url: Optional[str] = Field("", max_length=300)
    event_id: Optional[str] = None
    featured: bool = False
    published: bool = True
    order: int = 0


def _wall_of_fame_stories(stars: list) -> list:
    return [{"id": f"wof-{i}", "name": s.get("name", ""), "headline": s.get("year", ""), "achievement": s.get("year", ""),
             "photo_url": s.get("img", ""), "cover_url": "", "body": "", "video_url": s.get("video_url", ""),
             "featured": i < 3, "published": True, "order": i, "from_wall_of_fame": True}
            for i, s in enumerate(stars or []) if s.get("name")]


@api.get("/stories")
async def list_stories():
    items = await db.stories.find({"published": True}, {"_id": 0, "body": 0}).sort([("featured", -1), ("order", 1), ("created_at", -1)]).to_list(200)
    if items:
        return items
    s = await db.settings.find_one({"_id": "site"}) or {}
    return _wall_of_fame_stories(s.get("star_achievements") or DEFAULT_SETTINGS["star_achievements"])


@api.get("/stories/{sid}")
async def get_story(sid: str):
    if sid.startswith("wof-"):
        s = await db.settings.find_one({"_id": "site"}) or {}
        for st in _wall_of_fame_stories(s.get("star_achievements") or DEFAULT_SETTINGS["star_achievements"]):
            if st["id"] == sid:
                return st
        raise HTTPException(404, "Story not found")
    st = await db.stories.find_one({"id": sid, "published": True}, {"_id": 0})
    if not st:
        raise HTTPException(404, "Story not found")
    return st


async def _story_doc(body: StoryReq) -> dict:
    d = body.dict()
    d["photo_url"] = await save_media(d.get("photo_url") or "")
    d["cover_url"] = await save_media(d.get("cover_url") or "")
    for k in ("video_url", "instagram_url"):
        if d.get(k) and not d[k].startswith("https://"):
            raise HTTPException(400, "Links must start with https://")
    return d


@api.get("/admin/stories")
async def admin_stories(admin: dict = Depends(require_admin)):
    return await db.stories.find({}, {"_id": 0}).sort([("order", 1), ("created_at", -1)]).to_list(500)


@api.post("/admin/stories")
async def admin_create_story(body: StoryReq, admin: dict = Depends(require_admin)):
    d = await _story_doc(body)
    d.update({"id": str(uuid.uuid4()), "created_at": now_iso()})
    await db.stories.insert_one(dict(d))
    await audit(admin, "story.create", d["id"], {"name": d["name"]})
    return d


@api.put("/admin/stories/{sid}")
async def admin_update_story(sid: str, body: StoryReq, admin: dict = Depends(require_admin)):
    d = await _story_doc(body)
    d["updated_at"] = now_iso()
    res = await db.stories.update_one({"id": sid}, {"$set": d})
    if not res.matched_count:
        raise HTTPException(404, "Story not found")
    await audit(admin, "story.update", sid, {"name": d["name"]})
    return await db.stories.find_one({"id": sid}, {"_id": 0})


@api.delete("/admin/stories/{sid}")
async def admin_delete_story(sid: str, admin: dict = Depends(require_admin)):
    await db.stories.delete_one({"id": sid})
    await audit(admin, "story.delete", sid)
    return {"ok": True}


@api.post("/admin/stories/import-wall-of-fame")
async def admin_import_wall_of_fame(admin: dict = Depends(require_admin)):
    s = await db.settings.find_one({"_id": "site"}) or {}
    n = 0
    for st in _wall_of_fame_stories(s.get("star_achievements") or DEFAULT_SETTINGS["star_achievements"]):
        if await db.stories.find_one({"name": st["name"], "achievement": st["achievement"]}):
            continue
        st.pop("from_wall_of_fame", None)
        st.update({"id": str(uuid.uuid4()), "created_at": now_iso()})
        await db.stories.insert_one(st)
        n += 1
    await audit(admin, "story.import", "wall-of-fame", {"count": n})
    return {"imported": n}


# ---------------- Home banners ("boost" a campaign in the app and on the website) ----------------
class PromoReq(BaseModel):
    title: str = Field(..., min_length=2, max_length=100)
    subtitle: Optional[str] = Field("", max_length=200)
    image_url: Optional[str] = ""
    cta: Optional[str] = Field("Know more", max_length=30)
    link: Optional[str] = Field("", max_length=400)  # in-app path like /event/<id> or an https:// URL
    starts_at: Optional[str] = ""
    ends_at: Optional[str] = ""
    active: bool = True
    order: int = 0


def _check_link(link: str) -> str:
    link = (link or "").strip()
    if link and not (link.startswith("/") or link.startswith("https://")):
        raise HTTPException(400, "Link must be an app path like /event/... or start with https://")
    return link


@api.get("/promos")
async def list_promos():
    now = now_iso()
    items = await db.promos.find({"active": True}, {"_id": 0}).sort("order", 1).to_list(50)
    return [p for p in items if (not p.get("starts_at") or p["starts_at"] <= now) and (not p.get("ends_at") or p["ends_at"] >= now)]


@api.get("/admin/promos")
async def admin_promos(admin: dict = Depends(require_admin)):
    return await db.promos.find({}, {"_id": 0}).sort("order", 1).to_list(100)


async def _promo_doc(body: PromoReq) -> dict:
    d = body.dict()
    d["image_url"] = await save_media(d.get("image_url") or "")
    d["link"] = _check_link(d.get("link"))
    d["starts_at"] = _norm_dt(body.starts_at, "start")
    d["ends_at"] = _norm_dt(body.ends_at, "end")
    return d


@api.post("/admin/promos")
async def admin_create_promo(body: PromoReq, admin: dict = Depends(require_admin)):
    d = await _promo_doc(body)
    d.update({"id": str(uuid.uuid4()), "created_at": now_iso()})
    await db.promos.insert_one(dict(d))
    await audit(admin, "promo.create", d["id"], {"title": d["title"]})
    return d


@api.put("/admin/promos/{pid}")
async def admin_update_promo(pid: str, body: PromoReq, admin: dict = Depends(require_admin)):
    d = await _promo_doc(body)
    await db.promos.update_one({"id": pid}, {"$set": d})
    await audit(admin, "promo.update", pid, {"title": d["title"]})
    return await db.promos.find_one({"id": pid}, {"_id": 0})


@api.delete("/admin/promos/{pid}")
async def admin_delete_promo(pid: str, admin: dict = Depends(require_admin)):
    await db.promos.delete_one({"id": pid})
    await audit(admin, "promo.delete", pid)
    return {"ok": True}


# ---------------- Scheduled campaigns (in-app + push + email) ----------------
class CampaignReq(BaseModel):
    name: Optional[str] = Field("", max_length=100)
    title: str = Field(..., min_length=1, max_length=120)
    body: str = Field(..., min_length=1, max_length=2000)
    audience: Literal["all", "participants", "paid", "selected", "shortlisted", "event", "unpaid", "no_application"] = "all"
    event_id: Optional[str] = None
    link: Optional[str] = Field("", max_length=400)
    channels: List[Literal["inapp", "push", "email"]] = ["inapp", "push"]
    kind: Literal["update", "promotion"] = "promotion"
    schedule_at: Optional[str] = ""  # empty = send now
    status: Literal["draft", "scheduled"] = "scheduled"


async def _campaign_user_ids(c: dict) -> list:
    aud = c.get("audience")
    if aud == "unpaid":
        uids = await db.applications.distinct("user_id", {"is_draft": False, "payment_status": "pending"})
    elif aud == "no_application":
        applied = set(await db.applications.distinct("user_id", {"is_draft": False}))
        uids = [u["id"] for u in await db.users.find({"role": "participant"}, {"_id": 0, "id": 1}).to_list(200000) if u["id"] not in applied]
    else:
        uids = await _broadcast_user_ids(BroadcastReq(title="x", body="x", audience=aud, event_id=c.get("event_id")))
    if c.get("kind") == "promotion":  # people who switched off offers & promotions don't get them
        opted_out = set(await db.users.distinct("id", {"notify_promotions": False}))
        uids = [u for u in uids if u not in opted_out]
    return sorted(set(uids))


async def _deliver_campaign(cid: str) -> None:
    c = await db.campaigns.find_one({"id": cid}, {"_id": 0})
    if not c:
        return
    try:
        uids = await _campaign_user_ids(c)
        chans = c.get("channels") or ["inapp"]
        stats = {"recipients": len(uids), "inapp": 0, "push": 0, "email": 0}
        if "inapp" in chans:
            stats["inapp"] = await notify_users(uids, c["title"], c["body"], type_="announcement", link=c.get("link", ""), push=False)
        if "push" in chans:
            stats["push"] = await send_push(uids, c["title"], c["body"], {"link": c.get("link", "")})
        if "email" in chans and email_enabled():
            users = await db.users.find({"id": {"$in": uids}, "email": {"$ne": ""}}, {"_id": 0, "email": 1}).to_list(200000)
            for u in users:
                try:
                    await send_email(u["email"], c["title"], c["body"] + "\n\n— Alee Club\nTo stop offers, switch off 'Offers & promotions' in the app's Notifications screen.")
                    stats["email"] += 1
                except Exception:
                    pass
        await db.campaigns.update_one({"id": cid}, {"$set": {"status": "sent", "sent_at": now_iso(), "stats": stats}})
        await db.broadcasts.insert_one({"id": str(uuid.uuid4()), "title": c["title"], "body": c["body"], "audience": c["audience"],
                                        "event_id": c.get("event_id"), "sent": stats["recipients"], "sent_by": c.get("created_by", ""),
                                        "created_at": now_iso(), "campaign_id": cid})
    except Exception as e:
        logger.exception("campaign failed")
        await db.campaigns.update_one({"id": cid}, {"$set": {"status": "failed", "error": str(e)[:300]}})


@api.get("/admin/campaigns")
async def admin_campaigns(admin: dict = Depends(require_admin)):
    return await db.campaigns.find({}, {"_id": 0}).sort("created_at", -1).to_list(300)


@api.post("/admin/campaigns/preview")
async def admin_campaign_preview(body: CampaignReq, admin: dict = Depends(require_admin)):
    uids = await _campaign_user_ids(body.dict())
    devices = await db.push_tokens.count_documents({"user_id": {"$in": uids}}) if uids else 0
    return {"recipients": len(uids), "devices": devices, "push": push_enabled(), "email": email_enabled()}


@api.post("/admin/campaigns")
async def admin_create_campaign(body: CampaignReq, admin: dict = Depends(require_admin)):
    if body.audience == "event" and not body.event_id:
        raise HTTPException(400, "Choose an event")
    d = body.dict()
    d["link"] = _check_link(d.get("link"))
    d["schedule_at"] = _norm_dt(body.schedule_at, "schedule time")
    send_now = body.status == "scheduled" and (not d["schedule_at"] or d["schedule_at"] <= now_iso())
    d.update({"id": str(uuid.uuid4()), "created_at": now_iso(), "created_by": admin.get("name") or admin.get("email"),
              "status": "sending" if send_now else body.status})
    await db.campaigns.insert_one(dict(d))
    await audit(admin, "campaign.create", d["id"], {"title": d["title"], "audience": d["audience"], "schedule_at": d["schedule_at"]})
    if send_now:
        await _deliver_campaign(d["id"])
    return await db.campaigns.find_one({"id": d["id"]}, {"_id": 0})


@api.put("/admin/campaigns/{cid}")
async def admin_update_campaign(cid: str, body: CampaignReq, admin: dict = Depends(require_admin)):
    old = await db.campaigns.find_one({"id": cid}, {"_id": 0})
    if not old:
        raise HTTPException(404, "Campaign not found")
    if old.get("status") in ("sent", "sending"):
        raise HTTPException(400, "This campaign was already sent")
    d = body.dict()
    d["link"] = _check_link(d.get("link"))
    d["schedule_at"] = _norm_dt(body.schedule_at, "schedule time")
    send_now = body.status == "scheduled" and (not d["schedule_at"] or d["schedule_at"] <= now_iso())
    d["status"] = "sending" if send_now else body.status
    await db.campaigns.update_one({"id": cid}, {"$set": d})
    await audit(admin, "campaign.update", cid, {"title": d["title"], "status": d["status"]})
    if send_now:
        await _deliver_campaign(cid)
    return await db.campaigns.find_one({"id": cid}, {"_id": 0})


@api.post("/admin/campaigns/{cid}/cancel")
async def admin_cancel_campaign(cid: str, admin: dict = Depends(require_admin)):
    res = await db.campaigns.update_one({"id": cid, "status": {"$in": ["scheduled", "draft"]}}, {"$set": {"status": "cancelled"}})
    if not res.modified_count:
        raise HTTPException(400, "Only scheduled campaigns can be cancelled")
    await audit(admin, "campaign.cancel", cid)
    return {"ok": True}


@api.delete("/admin/campaigns/{cid}")
async def admin_delete_campaign(cid: str, admin: dict = Depends(require_admin)):
    await db.campaigns.delete_one({"id": cid, "status": {"$ne": "sending"}})
    await audit(admin, "campaign.delete", cid)
    return {"ok": True}


@api.get("/admin/engagement")
async def admin_engagement(admin: dict = Depends(require_admin)):
    return {
        "push": push_enabled(), "email": email_enabled(),
        "devices": await db.push_tokens.count_documents({}),
        "live_polls": len([p for p in await db.polls.find({"status": "live"}, {"_id": 0, "status": 1, "starts_at": 1, "ends_at": 1}).to_list(100) if _poll_state(p) == "live"]),
        "votes": await db.votes.count_documents({}),
        "scheduled_campaigns": await db.campaigns.count_documents({"status": "scheduled"}),
        "scheduled_results": await db.results.count_documents({"status": "scheduled"}),
        "stories": await db.stories.count_documents({}),
    }


# ---------------- Public highlights (one call for the website and the app's Spotlight) ----------------
@api.get("/public/highlights")
async def public_highlights():
    polls = await list_polls(None)
    results = (await list_results())[:4]
    stories = (await list_stories())[:9]
    promos = await list_promos()
    now = now_iso()[:10]
    events = await db.events.find({"status": {"$in": ["open", "upcoming"]}}, {"_id": 0, "banner_image": 0, "rounds": 0}
                                  ).sort("start_date", 1).to_list(20)
    events = [e for e in events if (e.get("end_date") or e.get("start_date") or "9999") >= now][:8]
    return {"polls": [p for p in polls if p["state"] in ("live", "upcoming")][:4], "results": results,
            "stories": stories, "promos": promos, "events": events}


# ---------------- Scheduler: sends due campaigns and publishes due results ----------------
async def _scheduler_tick() -> None:
    now = now_iso()
    while True:
        c = await db.campaigns.find_one_and_update({"status": "scheduled", "schedule_at": {"$lte": now, "$ne": ""}},
                                                   {"$set": {"status": "sending"}})
        if not c:
            break
        await _deliver_campaign(c["id"])
    while True:
        r = await db.results.find_one_and_update({"status": "scheduled", "publish_at": {"$lte": now, "$ne": ""}},
                                                 {"$set": {"status": "publishing"}})
        if not r:
            break
        await _publish_result(r["id"])


async def _scheduler_loop() -> None:
    while True:
        try:
            await _scheduler_tick()
        except Exception as e:
            logger.warning(f"scheduler: {e}")
        await asyncio.sleep(30)


# ---------------- Registration forms (offline-paid & new participants) ----------------
# A public form (no login needed) that replaces the paper "Application Form". Two kinds:
#   mode="paid": already paid the registration fee offline (Paytm / GPay / cash / cheque) and now fills the form.
#   mode="new":  not registered yet: pays by UPI first, and the form cannot be sent without the payment screenshot.
# Photos and payment screenshots are kept inside the submission and only admins can see them.
AUDITION_CITIES = ["Ahmedabad", "Bengaluru", "Chandigarh", "Delhi", "Hyderabad", "Indore", "Jaipur",
                   "Kolkata", "Lucknow", "Mumbai", "Nagpur", "Patna", "Pune"]
MEDIA_PREFS = ["still_modeling", "tv_serials", "movies", "ramp_modeling"]
HEARD_FROM = ["print_ad", "facebook", "instagram", "news_channel", "fm_channel", "friends", "other"]
PAY_METHODS = ["paytm", "gpay", "phonepe", "upi", "bank", "cash", "cheque", "dd", "other"]
REGFORM_STATUSES = ["submitted", "verified", "needs_info", "rejected"]
REGFORM_DEFAULTS = {
    "open": True,
    "title": "Alee Club 29th Miss & Mr Teen India 2027",
    "subtitle": "An IQ and personality contest, in the awareness of HIV/AIDS",
    "fee": 1200,  # rupees
    "pay_number": "9999907042",  # Paytm / Google Pay number
    "upi_id": "",
    "pay_name": "Alee Club",
    "cities": AUDITION_CITIES,
    "note": "",
}


async def _regform_settings() -> dict:
    s = await db.settings.find_one({"_id": "regform"}) or {}
    return {**REGFORM_DEFAULTS, **{k: v for k, v in s.items() if k != "_id"}}


class RegFormCreate(BaseModel):
    mode: Literal["paid", "new"]
    # (1) Candidate
    full_name: str = Field(..., min_length=2, max_length=80)
    mobile: str = Field(..., max_length=20)
    dob: str = Field(..., max_length=10)  # YYYY-MM-DD
    sex: Literal["female", "male", "other"]
    # (3) Address
    address: str = Field(..., min_length=3, max_length=300)
    city: str = Field(..., min_length=2, max_length=60)
    pin_code: str = Field("", max_length=10)
    phone_res: str = Field("", max_length=20)
    email: Optional[EmailStr] = None
    # (4)-(8) School and parents
    school: str = Field("", max_length=150)
    branch: str = Field("", max_length=80)  # class / course / branch
    father_name: str = Field("", max_length=80)
    father_phone: str = Field("", max_length=20)
    father_occupation: str = Field("", max_length=200)
    mother_name: str = Field("", max_length=80)
    mother_phone: str = Field("", max_length=20)
    mother_occupation: str = Field("", max_length=200)
    # (9)-(11)
    height: str = Field("", max_length=20)
    weight: str = Field("", max_length=10)
    complexion: str = Field("", max_length=30)
    # (12)-(16)
    media_preference: str = Field("", max_length=30)
    media_reason: str = Field("", max_length=1000)
    heard_from: str = Field("", max_length=30)
    cultural_activities: str = Field("", max_length=1500)
    why_participate: str = Field("", max_length=1500)
    audition_city: str = Field(..., max_length=40)
    # Guardian + declaration
    guardian_name: str = Field("", max_length=80)
    guardian_relation: str = Field("", max_length=40)
    declaration: bool = False
    # Payment
    payment_method: str = Field("", max_length=20)
    transaction_id: str = Field("", max_length=60)
    payment_date: str = Field("", max_length=10)
    amount_paid: Optional[int] = Field(None, ge=0, le=1_000_000)
    payment_screenshot: str = ""  # data URI
    # Photos
    photo: str = ""  # passport size (required)
    full_photo: str = ""  # optional full-length photo
    source: str = Field("", max_length=20)  # web / android / ios


def _age_from_dob(dob: str) -> int:
    try:
        d = datetime.strptime(dob, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(400, "Enter date of birth as DD/MM/YYYY")
    t = datetime.now(IST).date()
    age = t.year - d.year - ((t.month, t.day) < (d.month, d.day))
    if not 3 <= age <= 60:
        raise HTTPException(400, "Please check the date of birth")
    return age


def _image_or_400(value: str, label: str, required: bool) -> str:
    v = (value or "").strip()
    if not v:
        if required:
            raise HTTPException(400, f"Please upload the {label}")
        return ""
    _check_photo(v, label.capitalize())
    if not re.match(r"^data:image/[\w.+-]+;base64,", v):
        raise HTTPException(400, f"The {label} must be an image (JPG or PNG)")
    return v


def regform_ref(fid: str) -> str:
    return f"AC-{str(fid)[:6].upper()}"


@api.get("/registration-forms/config")
async def regform_config():
    s = await _regform_settings()
    return {k: s[k] for k in ("open", "title", "subtitle", "fee", "pay_number", "upi_id", "pay_name", "cities", "note")} | {
        "media_preferences": MEDIA_PREFS, "heard_from": HEARD_FROM, "payment_methods": PAY_METHODS,
    }


@api.post("/registration-forms")
async def submit_regform(body: RegFormCreate, request: Request, user: Optional[dict] = Depends(optional_user)):
    rate_limit(f"regform:{client_ip(request)}", 15, 3600)
    s = await _regform_settings()
    if not s.get("open", True):
        raise HTTPException(400, "This form is closed right now. Please contact Alee Club.")
    mobile = normalize_phone(body.mobile)
    age = _age_from_dob(body.dob)
    if body.audition_city not in (s.get("cities") or AUDITION_CITIES):
        raise HTTPException(400, "Please choose your audition city")
    if not body.declaration:
        raise HTTPException(400, "Please tick the declaration at the end of the form")
    if age < 18 and not (body.guardian_name.strip() and body.guardian_relation.strip()):
        raise HTTPException(400, "For participants under 18, enter the name and relationship of the parent / guardian")
    if body.media_preference and body.media_preference not in MEDIA_PREFS:
        raise HTTPException(400, "Invalid media preference")
    if body.heard_from and body.heard_from not in HEARD_FROM:
        raise HTTPException(400, "Invalid option for 'how did you come to know'")
    if body.payment_method and body.payment_method not in PAY_METHODS:
        raise HTTPException(400, "Invalid payment method")
    photo = _image_or_400(body.photo, "photo", True)
    full_photo = _image_or_400(body.full_photo, "full-length photo", False)
    # New registrations can't be sent without proof of payment. Already-paid participants need a screenshot
    # OR the transaction id / cheque number (old payments may not have a screenshot any more).
    shot = _image_or_400(body.payment_screenshot, "payment screenshot", body.mode == "new")
    txn = body.transaction_id.strip()
    if body.mode == "paid" and not shot and not txn:
        raise HTTPException(400, "Upload the payment screenshot or enter the transaction id / cheque number")

    name = re.sub(r"\s+", " ", body.full_name).strip()
    dup = await db.registration_forms.find_one(
        {"mobile": mobile, "full_name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}, "status": {"$ne": "rejected"}},
        {"_id": 0, "id": 1})
    if dup:
        raise HTTPException(400, f"A form for {name} with this mobile number is already submitted (reference {regform_ref(dup['id'])}). "
                                 "Contact Alee Club to make changes.")

    fid = str(uuid.uuid4())
    data = body.dict(exclude={"photo", "full_photo", "payment_screenshot", "mobile", "full_name", "email"})
    doc = {
        **data,
        "id": fid,
        "ref": regform_ref(fid),
        "full_name": name,
        "mobile": mobile,
        "email": (str(body.email).lower() if body.email else ""),
        "age": age,
        "transaction_id": txn,
        "photo": photo,
        "full_photo": full_photo,
        "payment_screenshot": shot,
        "has_screenshot": bool(shot),
        "contest": s.get("title", ""),
        "fee": int(s.get("fee") or 0),
        "status": "submitted",
        "admin_note": "",
        "user_id": (user or {}).get("id", ""),
        "ip": client_ip(request),
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }
    await db.registration_forms.insert_one(doc)
    asyncio.create_task(_email_regform(doc))
    return {"id": fid, "ref": doc["ref"], "status": "submitted"}


async def _email_regform(doc: dict) -> None:
    if not SMTP_HOST:
        return
    try:
        site = await db.settings.find_one({"_id": "site"}) or {}
        support = (site.get("support_email") or DEFAULT_SETTINGS["support_email"]).strip()
        kind = "Already paid (offline)" if doc["mode"] == "paid" else "New registration"
        if doc.get("email"):
            await send_email(doc["email"], f"Form received: {doc.get('contest')} ({doc['ref']})",
                             f"Hi {doc['full_name']},\n\nWe have received your application form for {doc.get('contest')}.\n"
                             f"Reference number: {doc['ref']}\nAudition city: {doc.get('audition_city')}\n\n"
                             f"Our team will check your payment and contact you on {doc['mobile'][2:]}.\n"
                             f"Questions? Write to {support}.\n\nTeam Alee Club")
        if support:
            await send_email(support, f"New form {doc['ref']} ({kind}): {doc['full_name']}",
                             f"{kind}\nName: {doc['full_name']}\nMobile: {doc['mobile']}\nEmail: {doc.get('email')}\n"
                             f"City: {doc.get('city')} | Audition: {doc.get('audition_city')}\nAge: {doc.get('age')}\n"
                             f"Transaction id: {doc.get('transaction_id') or '-'} | Screenshot: {'yes' if doc.get('has_screenshot') else 'no'}\n"
                             f"Open Admin > Registration Forms to verify.")
    except Exception as e:
        logger.warning("registration form email failed: %s", e)


_REGFORM_LIST_FIELDS = {"_id": 0, "photo": 0, "full_photo": 0, "payment_screenshot": 0}


@api.get("/admin/registration-forms")
async def admin_regforms(mode: str = "", status: str = "", q: str = "", admin: dict = Depends(require_admin)):
    query: dict = {}
    if mode in ("paid", "new"):
        query["mode"] = mode
    if status in REGFORM_STATUSES:
        query["status"] = status
    q = q.strip()
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        query["$or"] = [{"full_name": rx}, {"mobile": rx}, {"ref": rx}, {"email": rx}, {"transaction_id": rx}, {"city": rx}]
    items = await db.registration_forms.find(query, _REGFORM_LIST_FIELDS).sort("created_at", -1).to_list(2000)
    counts = {}
    async for r in db.registration_forms.aggregate([{"$group": {"_id": {"mode": "$mode", "status": "$status"}, "n": {"$sum": 1}}}]):
        counts[f"{r['_id'].get('mode')}:{r['_id'].get('status')}"] = r["n"]
    return {"items": items, "counts": counts}


@api.get("/admin/registration-forms/settings")
async def admin_regform_settings(admin: dict = Depends(require_admin)):
    return await _regform_settings()


class RegFormSettingsUpdate(BaseModel):
    open: Optional[bool] = None
    title: Optional[str] = Field(None, max_length=120)
    subtitle: Optional[str] = Field(None, max_length=200)
    fee: Optional[int] = Field(None, ge=0, le=1_000_000)
    pay_number: Optional[str] = Field(None, max_length=20)
    upi_id: Optional[str] = Field(None, max_length=80)
    pay_name: Optional[str] = Field(None, max_length=80)
    cities: Optional[List[str]] = None
    note: Optional[str] = Field(None, max_length=500)


@api.put("/admin/registration-forms/settings")
async def admin_regform_settings_update(body: RegFormSettingsUpdate, admin: dict = Depends(require_admin)):
    upd = {k: v for k, v in body.dict().items() if v is not None}
    if "cities" in upd:
        upd["cities"] = [c.strip()[:40] for c in upd["cities"] if c and c.strip()][:40]
        if not upd["cities"]:
            raise HTTPException(400, "Add at least one audition city")
    if upd:
        await db.settings.update_one({"_id": "regform"}, {"$set": upd}, upsert=True)
        await audit(admin, "regform.settings", "regform", {"fields": sorted(upd.keys())})
    return await _regform_settings()


@api.get("/admin/registration-forms/{fid}")
async def admin_regform_get(fid: str, admin: dict = Depends(require_admin)):
    doc = await db.registration_forms.find_one({"id": fid}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Form not found")
    return doc


class RegFormStatus(BaseModel):
    status: Literal["submitted", "verified", "needs_info", "rejected"]
    admin_note: str = Field("", max_length=1000)


@api.put("/admin/registration-forms/{fid}")
async def admin_regform_status(fid: str, body: RegFormStatus, admin: dict = Depends(require_admin)):
    res = await db.registration_forms.update_one(
        {"id": fid}, {"$set": {"status": body.status, "admin_note": body.admin_note.strip(), "updated_at": now_iso(),
                               "reviewed_by": admin.get("name") or admin.get("email", ""), "reviewed_at": now_iso()}})
    if not res.matched_count:
        raise HTTPException(404, "Form not found")
    await audit(admin, "regform.status", fid, {"status": body.status})
    return await db.registration_forms.find_one({"id": fid}, _REGFORM_LIST_FIELDS)


@api.delete("/admin/registration-forms/{fid}")
async def admin_regform_delete(fid: str, admin: dict = Depends(require_admin)):
    doc = await db.registration_forms.find_one({"id": fid}, {"_id": 0, "ref": 1, "full_name": 1})
    if not doc:
        raise HTTPException(404, "Form not found")
    await db.registration_forms.delete_one({"id": fid})
    await audit(admin, "regform.delete", fid, {"ref": doc.get("ref"), "name": doc.get("full_name")})
    return {"ok": True}


@app.on_event("startup")
async def spotlight_startup():
    try:
        await db.votes.create_index("key", unique=True)
        await db.votes.create_index("poll_id")
        await db.push_tokens.create_index("token", unique=True)
        await db.push_tokens.create_index("user_id")
        await db.media.create_index("id", unique=True)
        await db.event_updates.create_index([("event_id", 1), ("created_at", -1)])
        await db.campaigns.create_index([("status", 1), ("schedule_at", 1)])
        await db.results.create_index([("status", 1), ("publish_at", 1)])
        await db.registration_forms.create_index("id", unique=True)
        await db.registration_forms.create_index([("mobile", 1), ("created_at", -1)])
    except Exception as e:
        logger.warning(f"index error: {e}")
    if SCHEDULER_ENABLED:
        app.state.scheduler = asyncio.create_task(_scheduler_loop())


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
        await db.ledger.create_index("id", unique=True)
        await db.ledger.create_index([("date", -1)])
        await db.audit_log.create_index([("at", -1)])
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
