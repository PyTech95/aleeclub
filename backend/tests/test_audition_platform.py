"""
Offline tests for the audition platform: rounds and call letters, event updates, free voting,
results, star stories, banners and scheduled campaigns.

    cd backend && pytest tests -q
"""
from datetime import datetime, timedelta, timezone

from test_store_readiness import client, server, _register, _auth  # noqa: F401  (fixture + helpers)

PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="


def _admin(client):
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "Str0ng-Admin-Pass!"})
    return _auth(r.json()["token"])


def _event(client, title="Miss Teen India 2027 — Delhi Audition"):
    evs = client.get("/api/events").json()
    return next(e for e in evs if e["title"] == title)


def _apply(client, token, ev, name="Riya", age=16, public=True):
    body = {"event_id": ev["id"], "full_name": name, "age": age, "gender": "female", "city": "Delhi",
            "phone": "9876543210", "guardian_name": "Parent", "guardian_phone": "9876500000",
            "guardian_consent": True, "public_consent": public}
    r = client.post("/api/applications", json=body, headers=_auth(token))
    assert r.status_code == 200, r.text
    return r.json()


def test_parent_can_register_two_children_but_not_twice(client):
    tok = _register(client, "parent@example.com")
    ev = _event(client)
    _apply(client, tok, ev, "Child One")
    _apply(client, tok, ev, "Child Two")
    r = client.post("/api/applications", json={"event_id": ev["id"], "full_name": "child one", "age": 15, "gender": "female",
                                                "city": "Delhi", "phone": "9876543210", "guardian_name": "P",
                                                "guardian_phone": "9876500000", "guardian_consent": True}, headers=_auth(tok))
    assert r.status_code == 400


def test_rounds_move_slots_and_journey(client):
    adm = _admin(client)
    tok = _register(client, "kid@example.com")
    ev = _event(client)
    appd = _apply(client, tok, ev)
    pipe = client.get(f"/api/admin/events/{ev['id']}/pipeline", headers=adm).json()
    assert [r["key"] for r in pipe["rounds"]][0] == "registration"
    r = client.post(f"/api/admin/events/{ev['id']}/move", headers=adm,
                    json={"application_ids": [appd["id"]], "round_key": "audition", "status": "shortlisted"})
    assert r.json()["updated"] == 1
    r = client.post(f"/api/admin/events/{ev['id']}/slots", headers=adm, json={
        "application_ids": [appd["id"]], "round_key": "audition", "date": "2027-04-15", "start_time": "10:30",
        "venue": "Siri Fort Auditorium", "city": "Delhi"})
    assert r.status_code == 200, r.text
    j = client.get(f"/api/applications/{appd['id']}/journey", headers=_auth(tok)).json()
    assert j["current_round"]["key"] == "audition"
    assert j["application"]["slot"]["time"] == "10:30"
    assert j["application"]["roll_no"].startswith("DEL-")
    states = [x["state"] for x in j["rounds"]]
    assert states[:3] == ["done", "done", "current"]
    notes = client.get("/api/notifications", headers=_auth(tok)).json()
    assert any("call letter" in n["title"] for n in notes)
    assert any(n.get("link") == f"/track/{appd['id']}" for n in notes)
    # someone else cannot read it
    other = _register(client, "other@example.com")
    assert client.get(f"/api/applications/{appd['id']}/journey", headers=_auth(other)).status_code == 403


def test_event_updates_notify_applicants(client):
    adm = _admin(client)
    tok = _register(client, "upd@example.com")
    ev = _event(client)
    _apply(client, tok, ev)
    r = client.post(f"/api/admin/events/{ev['id']}/updates", headers=adm, json={"title": "Venue changed", "body": "New venue: X"})
    assert r.json()["notified"] >= 1
    assert any("Venue changed" in n["title"] for n in client.get("/api/notifications", headers=_auth(tok)).json())
    assert client.get(f"/api/events/{ev['id']}/updates").json()[0]["title"] == "Venue changed"


def test_voting_is_free_once_per_day_and_needs_consent(client):
    adm = _admin(client)
    tok = _register(client, "cand@example.com")
    ev = _event(client, "Mrs India 2027")
    a1 = _apply(client, tok, ev, "Public Kid", age=30, public=True)
    a2 = _apply(client, tok, ev, "Private Kid", age=30, public=False)

    pc = client.get(f"/api/admin/events/{ev['id']}/public-candidates", headers=adm).json()
    assert [c["name"] for c in pc["candidates"]] == ["Public Kid"] and pc["hidden_without_consent"] == 1
    # a candidate without consent is refused
    bad = client.post("/api/admin/polls", headers=adm, json={"title": "People's Choice", "status": "live",
                                                                "candidates": [{"name": "Private Kid", "application_id": a2["id"]}]})
    assert bad.status_code == 400
    poll = client.post("/api/admin/polls", headers=adm, json={
        "title": "People's Choice", "status": "live", "vote_limit": "daily",
        "candidates": [{"name": "Public Kid", "application_id": a1["id"], "photo_url": PIXEL}, {"name": "Guest Star"}]}).json()
    assert poll["candidates"][0]["photo_url"].startswith("/api/media/")
    assert client.get(poll["candidates"][0]["photo_url"]).status_code == 200
    voter = _register(client, "fan@example.com")
    # must be logged in
    assert client.post(f"/api/polls/{poll['id']}/vote", json={"candidate_id": poll["candidates"][0]["id"]}).status_code == 401
    r = client.post(f"/api/polls/{poll['id']}/vote", json={"candidate_id": poll["candidates"][0]["id"]}, headers=_auth(voter))
    assert r.status_code == 200, r.text
    assert r.json()["my_vote"] == poll["candidates"][0]["id"] and r.json()["can_vote"] is False
    assert "votes" not in r.json()["candidates"][0]  # counts hidden while live unless admin chooses
    r = client.post(f"/api/polls/{poll['id']}/vote", json={"candidate_id": poll["candidates"][1]["id"]}, headers=_auth(voter))
    assert r.status_code == 400
    adm_list = client.get("/api/admin/polls", headers=adm).json()
    assert adm_list[0]["total_votes"] == 1
    # closing reveals results
    p = adm_list[0]
    upd = {k: p[k] for k in ("title", "description", "event_id", "vote_limit", "show_counts", "results_public")}
    upd.update({"status": "closed", "candidates": [{k: c[k] for k in ("id", "name", "application_id", "photo_url")} for c in p["candidates"]]})
    assert client.put(f"/api/admin/polls/{p['id']}", headers=adm, json=upd).status_code == 200
    pub = client.get(f"/api/polls/{p['id']}").json()
    assert pub["state"] == "closed" and pub["candidates"][0]["votes"] == 1
    # withdrawing consent removes the candidate
    client.put(f"/api/applications/{a1['id']}/public-consent", headers=_auth(tok), json={"public_consent": False})
    assert all(c.get("application_id") != a1["id"] for c in client.get(f"/api/polls/{p['id']}").json()["candidates"])


def test_results_publish_now_and_scheduled(client):
    adm = _admin(client)
    tok = _register(client, "winner@example.com")
    ev = _event(client)
    a = _apply(client, tok, ev, "Winner Kid")
    r = client.post("/api/admin/results", headers=adm, json={
        "title": "Miss Teen India 2027", "event_id": ev["id"], "status": "published",
        "winners": [{"title": "Winner", "name": "Winner Kid", "application_id": a["id"]}]})
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "published"
    assert len(client.get("/api/results").json()) == 1
    j = client.get(f"/api/applications/{a['id']}/journey", headers=_auth(tok)).json()
    assert j["titles"][0]["title"] == "Winner"
    # scheduled for the past -> published by the scheduler tick
    past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    r = client.post("/api/admin/results", headers=adm, json={"title": "Kids India", "status": "scheduled", "publish_at": past,
                                                             "winners": [{"title": "Winner", "name": "Guest"}]})
    assert r.json()["status"] == "scheduled"
    client.portal.call(server._scheduler_tick)
    assert len(client.get("/api/results").json()) == 2


def test_stories_fallback_and_crud(client):
    adm = _admin(client)
    fallback = client.get("/api/stories").json()
    assert fallback and fallback[0]["id"].startswith("wof-")
    assert client.get(f"/api/stories/{fallback[0]['id']}").status_code == 200
    r = client.post("/api/admin/stories", headers=adm, json={"name": "Mahee", "headline": "From Delhi to the ramp", "photo_url": PIXEL, "body": "Story"})
    assert r.status_code == 200
    items = client.get("/api/stories").json()
    assert [s["name"] for s in items] == ["Mahee"]
    assert client.post("/api/admin/stories", headers=adm, json={"name": "X", "headline": "Bad link", "video_url": "http://x"}).status_code == 400
    assert client.post("/api/admin/stories/import-wall-of-fame", headers=adm).json()["imported"] >= 1


def test_campaign_now_scheduled_cancel_and_optout(client):
    adm = _admin(client)
    tok = _register(client, "fan2@example.com")
    out = _register(client, "quiet@example.com")
    client.put("/api/users/me/notification-prefs", headers=_auth(out), json={"notify_promotions": False})
    r = client.post("/api/admin/campaigns", headers=adm, json={"title": "Auditions open", "body": "Register now", "audience": "participants",
                                                               "kind": "promotion", "link": "/(tabs)/events"})
    assert r.json()["status"] == "sent"
    assert r.json()["stats"]["inapp"] >= 1
    assert any(n["title"] == "Auditions open" for n in client.get("/api/notifications", headers=_auth(tok)).json())
    assert not any(n["title"] == "Auditions open" for n in client.get("/api/notifications", headers=_auth(out)).json())
    future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    r = client.post("/api/admin/campaigns", headers=adm, json={"title": "Tomorrow", "body": "x", "schedule_at": future})
    assert r.json()["status"] == "scheduled"
    assert client.post(f"/api/admin/campaigns/{r.json()['id']}/cancel", headers=adm).status_code == 200
    assert client.post("/api/admin/campaigns", headers=adm, json={"title": "x", "body": "x", "link": "javascript:alert(1)"}).status_code == 400


def test_promos_and_highlights(client):
    adm = _admin(client)
    client.post("/api/admin/promos", headers=adm, json={"title": "Early bird ends soon", "link": "/(tabs)/events"})
    future = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    client.post("/api/admin/promos", headers=adm, json={"title": "Not yet", "starts_at": future})
    assert [p["title"] for p in client.get("/api/promos").json()] == ["Early bird ends soon"]
    h = client.get("/api/public/highlights").json()
    assert set(h) == {"polls", "results", "stories", "promos", "events"}


def test_push_token_register_and_delete_account_cleans_up(client):
    tok = _register(client, "push@example.com")
    assert client.post("/api/users/me/push-token", headers=_auth(tok), json={"token": "x" * 40, "platform": "android"}).status_code == 200
    assert client.delete("/api/users/me", headers=_auth(tok)).status_code == 200
    assert client.portal.call(server.db.push_tokens.count_documents, {}) == 0
