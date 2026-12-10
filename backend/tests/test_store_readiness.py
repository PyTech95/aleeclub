"""
Offline tests for the security / store-readiness fixes. They run against an in-memory
MongoDB (mongomock-motor), so no database or network is needed:

    pip install pytest mongomock-motor
    cd backend && pytest tests/test_store_readiness.py -q
"""
import hashlib
import hmac
import importlib
import json
import os
import sys

import pytest

os.environ.update({
    "SEED_SAMPLE_EVENTS": "true",
    "MONGO_URL": "mongodb://localhost:27017",
    "DB_NAME": "alee_test",
    "JWT_SECRET": "test-secret-test-secret-test-secret-123",
    "ADMIN_EMAIL": "admin@example.com",
    "ADMIN_PASSWORD": "Str0ng-Admin-Pass!",
    "RAZORPAY_KEY_ID": "rzp_test_key",
    "RAZORPAY_KEY_SECRET": "rzp_test_secret",
    "RAZORPAY_WEBHOOK_SECRET": "whsec_test",
    "OTP_DEV_LOG": "true",
    "SMTP_HOST": "smtp.example.com",
    "SMTP_FROM": "noreply@example.com",
})

import mongomock_motor  # noqa: E402
import motor.motor_asyncio  # noqa: E402

motor.motor_asyncio.AsyncIOMotorClient = mongomock_motor.AsyncMongoMockClient
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
server = importlib.import_module("server")

from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture()
def client(monkeypatch):
    server._rate_buckets.clear()
    with TestClient(server.app) as c:
        yield c


def _register(client, email="star@example.com", password="Password123"):
    r = client.post("/api/auth/register", json={"name": "Star", "email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_config_flags(client):
    cfg = client.get("/api/config").json()
    assert cfg["phone_otp_enabled"] is True
    assert cfg["payments_mode"] == "live"
    assert cfg["razorpay_key_id"] == "rzp_test_key"


def test_register_cannot_pick_role(client):
    r = client.post("/api/auth/register", json={"name": "X", "email": "x@example.com", "password": "Password123", "role": "judge"})
    assert r.json()["user"]["role"] == "participant"


def test_admin_seeded_from_env(client):
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "Str0ng-Admin-Pass!"})
    assert r.status_code == 200
    assert r.json()["user"]["role"] == "admin"
    r = client.post("/api/auth/login", json={"email": "admin@aleeclub.com", "password": "Admin@123"})
    assert r.status_code == 401


def test_phone_otp_is_random_and_checked(client, monkeypatch):
    monkeypatch.setattr(server.secrets, "randbelow", lambda n: 424242)
    r = client.post("/api/auth/phone/start", json={"phone": "9876543210"})
    assert r.status_code == 200
    assert "424242" not in r.text and "test_code" not in r.json()
    assert client.post("/api/auth/phone/verify", json={"phone": "9876543210", "code": "123456"}).status_code == 401
    r = client.post("/api/auth/phone/verify", json={"phone": "9876543210", "code": "424242"})
    assert r.status_code == 200, r.text
    # code is single-use
    assert client.post("/api/auth/phone/verify", json={"phone": "9876543210", "code": "424242"}).status_code == 401


def test_forgot_password_never_returns_code(client, monkeypatch):
    sent = {}

    async def fake_send(to, subject, body):
        sent["body"] = body

    monkeypatch.setattr(server, "send_email", fake_send)
    monkeypatch.setattr(server.secrets, "randbelow", lambda n: 135790)
    _register(client, "reset@example.com")
    r = client.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    assert r.status_code == 200
    assert "135790" not in r.text and "reset_token" not in r.json()
    assert "135790" in sent["body"]
    bad = client.post("/api/auth/reset-password", json={"email": "reset@example.com", "reset_token": "000000", "new_password": "NewPassword1"})
    assert bad.status_code == 400
    ok = client.post("/api/auth/reset-password", json={"email": "reset@example.com", "reset_token": "135790", "new_password": "NewPassword1"})
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"email": "reset@example.com", "password": "NewPassword1"}).status_code == 200


def _event_id(client):
    events = client.get("/api/events").json()
    return next(e["id"] for e in events if e["category"] == "miss-teen")


def _apply(client, token, age=16, consent=True):
    return client.post("/api/applications", headers=_auth(token), json={
        "event_id": _event_id(client), "full_name": "Star", "age": age, "gender": "female",
        "city": "Delhi", "phone": "9876500001",
        "guardian_name": "Parent" if consent else "", "guardian_phone": "9876500002" if consent else "",
        "guardian_consent": consent,
    })


def test_minor_needs_guardian_consent(client):
    token = _register(client, "minor@example.com")
    assert _apply(client, token, age=15, consent=False).status_code == 400
    assert _apply(client, token, age=15, consent=True).status_code == 200


def test_payment_cannot_be_faked(client, monkeypatch):
    token = _register(client, "pay@example.com")
    app_id = _apply(client, token).json()["id"]

    class FakeOrders:
        def create(self, data):
            return {"id": "order_TEST123"}

    class FakeRzp:
        def __init__(self, auth):
            self.order = FakeOrders()

    import razorpay
    monkeypatch.setattr(razorpay, "Client", FakeRzp)
    order = client.post("/api/payments/create-order", headers=_auth(token), json={"application_id": app_id}).json()
    assert order["mode"] == "live" and order["order_id"] == "order_TEST123"

    # old "mock" shortcut no longer works
    r = client.post("/api/payments/verify", headers=_auth(token), json={"application_id": app_id, "mock": True})
    assert r.status_code == 400
    r = client.post("/api/payments/verify", headers=_auth(token), json={
        "application_id": app_id, "razorpay_order_id": "order_TEST123",
        "razorpay_payment_id": "pay_1", "razorpay_signature": "forged"})
    assert r.status_code == 400

    sig = hmac.new(b"rzp_test_secret", b"order_TEST123|pay_1", hashlib.sha256).hexdigest()
    r = client.post("/api/payments/verify", headers=_auth(token), json={
        "application_id": app_id, "razorpay_order_id": "order_TEST123",
        "razorpay_payment_id": "pay_1", "razorpay_signature": sig})
    assert r.status_code == 200
    assert client.get(f"/api/applications/{app_id}", headers=_auth(token)).json()["payment_status"] == "paid"


def test_webhook_requires_signature(client):
    body = json.dumps({"event": "payment.captured", "payload": {}}).encode()
    assert client.post("/api/payments/webhook", content=body, headers={"x-razorpay-signature": "nope"}).status_code == 400
    sig = hmac.new(b"whsec_test", body, hashlib.sha256).hexdigest()
    assert client.post("/api/payments/webhook", content=body, headers={"x-razorpay-signature": sig}).status_code == 200


def test_delete_my_account(client):
    token = _register(client, "bye@example.com")
    assert client.delete("/api/users/me", headers=_auth(token)).status_code == 200
    assert client.get("/api/auth/me", headers=_auth(token)).status_code == 401
    assert client.post("/api/auth/login", json={"email": "bye@example.com", "password": "Password123"}).status_code == 401


def test_public_deletion_request(client):
    r = client.post("/api/account-deletion-requests", json={"email": "someone@example.com", "reason": "no longer needed"})
    assert r.status_code == 200
    admin = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "Str0ng-Admin-Pass!"}).json()["token"]
    items = client.get("/api/admin/deletion-requests", headers=_auth(admin)).json()
    assert items and items[0]["email"] == "someone@example.com"


def test_login_rate_limited(client):
    _register(client, "rl@example.com")
    codes = [client.post("/api/auth/login", json={"email": "rl@example.com", "password": "wrong-pass"}).status_code for _ in range(12)]
    assert 429 in codes


def test_support_email_setting(client):
    assert client.get("/api/settings").json()["support_email"] == "alee_club97@yahoo.co.in"
    admin = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "Str0ng-Admin-Pass!"}).json()["token"]
    assert client.put("/api/settings", headers=_auth(admin), json={"support_email": "not-an-email"}).status_code == 422
    user = _register(client, "plain@example.com")
    assert client.put("/api/settings", headers=_auth(user), json={"support_email": "x@example.com"}).status_code == 403
    r = client.put("/api/settings", headers=_auth(admin), json={"support_email": "Help@AleeClub.net"})
    assert r.status_code == 200 and r.json()["support_email"] == "help@aleeclub.net"
    assert client.get("/api/settings").json()["support_email"] == "help@aleeclub.net"
