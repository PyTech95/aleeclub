"""
Offline tests for the public registration form (already-paid participants and new registrations).

    cd backend && pytest tests -q
"""
from test_store_readiness import client, server, _auth  # noqa: F401  (fixture + helpers)

PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="


def _admin(client):
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "Str0ng-Admin-Pass!"})
    return _auth(r.json()["token"])


def _form(**over):
    body = {
        "mode": "paid", "full_name": "Riya Sharma", "mobile": "9876543210", "dob": "2011-05-04", "sex": "female",
        "address": "12, MG Road", "city": "Delhi", "pin_code": "110001", "email": "riya@example.com",
        "school": "DPS", "branch": "9th", "father_name": "Raj", "mother_name": "Sita",
        "height": "5'2\"", "weight": "45", "complexion": "Fair", "media_preference": "movies",
        "heard_from": "instagram", "audition_city": "Delhi", "guardian_name": "Raj Sharma",
        "guardian_relation": "Father", "declaration": True, "payment_method": "paytm",
        "transaction_id": "T123456", "photo": PIXEL,
    }
    body.update(over)
    return body


def test_config_is_public(client):
    r = client.get("/api/registration-forms/config")
    assert r.status_code == 200
    c = r.json()
    assert c["fee"] == 1200 and "Delhi" in c["cities"] and c["open"] is True


def test_paid_form_needs_screenshot_or_txn(client):
    r = client.post("/api/registration-forms", json=_form(transaction_id=""))
    assert r.status_code == 400 and "screenshot" in r.text
    r = client.post("/api/registration-forms", json=_form())
    assert r.status_code == 200, r.text
    assert r.json()["ref"].startswith("AC-")


def test_new_form_needs_screenshot_and_photo(client):
    r = client.post("/api/registration-forms", json=_form(mode="new", full_name="Aman K", mobile="9811111111"))
    assert r.status_code == 400 and "payment screenshot" in r.text
    r = client.post("/api/registration-forms", json=_form(mode="new", full_name="Aman K", mobile="9811111111",
                                                          payment_screenshot=PIXEL, photo=""))
    assert r.status_code == 400 and "photo" in r.text
    r = client.post("/api/registration-forms", json=_form(mode="new", full_name="Aman K", mobile="9811111111",
                                                          payment_screenshot=PIXEL))
    assert r.status_code == 200, r.text


def test_rules_minor_guardian_declaration_duplicate(client):
    r = client.post("/api/registration-forms", json=_form(full_name="Kid A", guardian_name=""))
    assert r.status_code == 400 and "guardian" in r.text
    r = client.post("/api/registration-forms", json=_form(full_name="Kid A", declaration=False))
    assert r.status_code == 400
    r = client.post("/api/registration-forms", json=_form(full_name="Kid A", audition_city="Paris"))
    assert r.status_code == 400
    r = client.post("/api/registration-forms", json=_form(full_name="Kid A", photo="data:text/html;base64,PGI+"))
    assert r.status_code == 400
    assert client.post("/api/registration-forms", json=_form(full_name="Kid A")).status_code == 200
    r = client.post("/api/registration-forms", json=_form(full_name="kid a"))
    assert r.status_code == 400 and "already submitted" in r.text


def test_admin_list_detail_status_and_privacy(client):
    adm = _admin(client)
    fid = client.post("/api/registration-forms", json=_form(full_name="Neha V", mobile="9822222222",
                                                            payment_screenshot=PIXEL)).json()["id"]
    assert client.get("/api/admin/registration-forms").status_code in (401, 403)
    data = client.get("/api/admin/registration-forms", headers=adm, params={"q": "neha"}).json()
    assert len(data["items"]) == 1 and "photo" not in data["items"][0]
    full = client.get(f"/api/admin/registration-forms/{fid}", headers=adm).json()
    assert full["photo"] == PIXEL and full["payment_screenshot"] == PIXEL and full["age"] >= 13
    r = client.put(f"/api/admin/registration-forms/{fid}", headers=adm, json={"status": "verified", "admin_note": "ok"})
    assert r.json()["status"] == "verified"
    s = client.put("/api/admin/registration-forms/settings", headers=adm, json={"open": False, "fee": 1500}).json()
    assert s["fee"] == 1500
    r = client.post("/api/registration-forms", json=_form(full_name="Late Kid", mobile="9833333333"))
    assert r.status_code == 400 and "closed" in r.text
    client.put("/api/admin/registration-forms/settings", headers=adm, json={"open": True})
    assert client.delete(f"/api/admin/registration-forms/{fid}", headers=adm).json()["ok"]
