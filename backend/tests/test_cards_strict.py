import io
import json
from datetime import date, timedelta

from fastapi.testclient import TestClient
from PIL import Image

from app.db.seed import seed_all
from app.db.session import SessionLocal
from app.main import app

client = TestClient(app)


def _login(email: str, password: str = "password123") -> dict:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _make_sample_photo_bytes() -> bytes:
    img = Image.new("RGB", (600, 600), "#1E3A8A")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_auth_refresh_and_readable_422():
    auth = _login("permit.officer@mining.co.id")
    assert auth["user"]["email"] == "permit.officer@mining.co.id"

    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": auth["refresh_token"]})
    assert ref.status_code == 200
    assert ref.json()["access_token"]

    reused = client.post("/api/v1/auth/refresh", json={"refresh_token": auth["refresh_token"]})
    assert reused.status_code == 401

    bad = client.post("/api/v1/auth/login", json={"email": "a"})
    assert bad.status_code == 422
    assert isinstance(bad.json()["detail"], str)


def test_seeder_idempotency():
    with SessionLocal() as db:
        seed_all(db)
        seed_all(db)


def test_create_simper_with_photo_approve_print_html_and_templates():
    officer = _login("permit.officer@mining.co.id")
    hse = _login("hse.manager@mining.co.id")

    # 1. Inspect seeded templates & master units
    tpls = client.get("/api/v1/templates", headers=_headers(officer["access_token"])).json()["items"]
    assert len(tpls) >= 4
    simper_tpl = next(t for t in tpls if t["card_type"] == "SIMPER")

    units = client.get("/api/v1/masters/units", headers=_headers(officer["access_token"])).json()["items"]
    assert len(units) >= 10

    # 2. Permit Officer submits a SIMPER request WITH an uploaded passport photo
    photo_bytes = _make_sample_photo_bytes()
    today = date.today()
    res = client.post(
        "/api/v1/cards",
        headers=_headers(officer["access_token"]),
        data={
            "card_type": "SIMPER",
            "template_id": simper_tpl["id"],
            "holder_name": "Rizky Ramadhan",
            "employee_code": "EMP-778",
            "company_name": "PT Mining Operations Indonesia",
            "position_title": "Haul Truck Driver",
            "blood_type": "AB+",
            "emergency_contact": "0812-3333-4444",
            "sim_polisi_class": "SIM B2 Umum",
            "sim_polisi_number": "9102-8877-0011",
            "authorized_units": json.dumps(["LV-4X4 — Light Vehicle 4x4", "DT-HD785 — Dump Truck HD785"]),
            "access_zones": json.dumps(["Active Mining Pit", "Hauling Road"]),
            "theory_score": "90",
            "practical_score": "93",
            "request_date": today.isoformat(),
            "request_time": "09:15",
            "issue_date": today.isoformat(),
            "expiry_date": (today + timedelta(days=365)).isoformat(),
        },
        files={"photo": ("rizky_photo.png", photo_bytes, "image/png")},
    )
    assert res.status_code == 201, res.text
    card = res.json()
    assert card["card_number"].startswith("SMP-")
    assert card["status"] == "PENDING_APPROVAL"
    assert card["photo_path"] and card["photo_path"].startswith("/uploads/photos/")

    # Photo is directly served via StaticFiles /uploads mount
    photo_get = client.get(card["photo_path"])
    assert photo_get.status_code == 200
    assert photo_get.headers["content-type"].startswith("image/")

    # 3. Officer cannot approve (403); HSE Manager approves & issues
    deny_app = client.post(f"/api/v1/cards/{card['id']}/approve", headers=_headers(officer["access_token"]))
    assert deny_app.status_code == 403

    app_res = client.post(
        f"/api/v1/cards/{card['id']}/approve",
        headers=_headers(hse["access_token"]),
        json={"approval_notes": "Defensive driving & medical cleared."},
    )
    assert app_res.status_code == 200, app_res.text
    assert app_res.json()["status"] == "ISSUED"
    assert app_res.json()["validity_state"] == "ACTIVE"

    # 4. Print HTML renders CR80 Front & Back with embedded base64 photo + SVG QR code
    html_res = client.get(f"/api/v1/cards/{card['id']}/print", headers=_headers(officer["access_token"]))
    assert html_res.status_code == 200
    assert "Rizky Ramadhan" in html_res.text
    assert "data:image/jpeg;base64," in html_res.text
    assert "<svg" in html_res.text
    assert "SIMPER" in html_res.text

    # 5. Analytics & CSV Export work
    an = client.get("/api/v1/analytics/overview", headers=_headers(hse["access_token"]))
    assert an.status_code == 200
    assert an.json()["kpis"]["active_issued"] >= 1

    csv_res = client.get("/api/v1/cards/export", headers=_headers(hse["access_token"]))
    assert csv_res.status_code == 200
    assert "Card Number" in csv_res.text


def test_admin_edit_user_and_password_revocation():
    adm = _login("admin@mining.co.id")
    emp = _login("employee@mining.co.id")
    old_refresh = emp["refresh_token"]
    emp_id = emp["user"]["id"]

    upd = client.patch(
        f"/api/v1/users/{emp_id}",
        headers=_headers(adm["access_token"]),
        json={"phone": "0812-8888-7777", "password": "newpassword123"},
    )
    assert upd.status_code == 200
    assert upd.json()["phone"] == "0812-8888-7777"

    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert ref.status_code == 401

    assert _login("employee@mining.co.id", "newpassword123")["access_token"]

    # Restore demo password
    client.patch(
        f"/api/v1/users/{emp_id}",
        headers=_headers(adm["access_token"]),
        json={"password": "password123"},
    )
