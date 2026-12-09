from datetime import date, datetime, timedelta, timezone

from PIL import Image, ImageDraw
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    CardTemplate,
    Department,
    Permission,
    PermitCard,
    PermitUnit,
    Role,
    RolePermission,
    Site,
    User,
    UserRole,
)

PERMISSIONS = [
    ("*", "Full system wildcard access"),
    ("dashboard:view", "View Permit, SIMPER & KIMPER analytics dashboard"),
    ("card:create", "Submit permit / SIMPER / KIMPER card requests with photo"),
    ("card:view_all", "View all employee and contractor permit cards across sites"),
    ("card:issue", "Create, edit photos, and print cards on behalf of employees"),
    ("card:approve", "Approve, issue, suspend, or revoke permit cards"),
    ("template:manage", "Create and customize card templates and authorized equipment/units"),
    ("master:manage", "Manage sites and departments"),
    ("rbac:manage", "Manage users, passwords, dynamic roles, and permissions"),
]

ROLES = {
    "ADMIN": ("System Administrator", "Full system access", ["*"]),
    "HSE_MANAGER": (
        "HSE Manager / KTT",
        "Final approval & issuance of Mine Permit, SIMPER & KIMPER cards plus template management",
        [
            "dashboard:view",
            "card:create",
            "card:view_all",
            "card:issue",
            "card:approve",
            "template:manage",
            "master:manage",
        ],
    ),
    "PERMIT_OFFICER": (
        "Permit & Safety Officer",
        "Processes card applications, uploads employee photos, checks test scores & prints cards",
        ["dashboard:view", "card:create", "card:view_all", "card:issue"],
    ),
    "EMPLOYEE": (
        "Employee",
        "Requests own Mine Permit / SIMPER / KIMPER and views digital card",
        ["card:create"],
    ),
}

CARD_TEMPLATES = [
    {
        "code": "TPL-PERMIT",
        "name": "Standard Mine Permit / Site ID Card (Portrait)",
        "card_type": "MINE_PERMIT",
        "orientation": "PORTRAIT",
        "primary_color": "#1E3A8A",
        "accent_color": "#0284C7",
        "badge_label": "MINE PERMIT",
        "company_title": "PT MINING OPERATIONS INDONESIA",
        "company_subtitle": "Site Security & HSE Access Control",
        "authority_title": "Kepala Teknik Tambang (KTT)",
        "back_terms": (
            "1. Must be worn visibly at all times inside operational mining zones.\n"
            "2. Strictly non-transferable and remains property of PT Mining Operations Indonesia.\n"
            "3. Complete daily Fit-To-Work check and wear mandatory PPE before entering pit areas.\n"
            "4. Report immediately to HSE / Security if lost or damaged."
        ),
    },
    {
        "code": "TPL-SIMPER",
        "name": "SIMPER — Company Driving License (Landscape)",
        "card_type": "SIMPER",
        "orientation": "LANDSCAPE",
        "primary_color": "#065F46",
        "accent_color": "#10B981",
        "badge_label": "SIMPER",
        "company_title": "PT MINING OPERATIONS INDONESIA",
        "company_subtitle": "Surat Izin Mengemudi Perusahaan (Company Driving Permit)",
        "authority_title": "HSE Manager / Safety Superintendent",
        "back_terms": (
            "1. Valid ONLY for the vehicle/unit classes listed on this card.\n"
            "2. Always obey site speed limits, radio communication, and pre-start P2H checks.\n"
            "3. Driving under fatigue, illness, or prohibited substances causes immediate revocation.\n"
            "4. Must carry valid Police License (SIM Polisi) together with this SIMPER."
        ),
    },
    {
        "code": "TPL-KIMPER",
        "name": "KIMPER — Equipment & High-Risk Permit (Landscape)",
        "card_type": "KIMPER",
        "orientation": "LANDSCAPE",
        "primary_color": "#9A3412",
        "accent_color": "#F59E0B",
        "badge_label": "KIMPER",
        "company_title": "PT MINING OPERATIONS INDONESIA",
        "company_subtitle": "Kartu Izin Mengoperasikan Peralatan & Kerja Khusus",
        "authority_title": "HSE Manager / Plant Superintendent",
        "back_terms": (
            "1. Holder is certified to operate ONLY the listed equipment / high-risk tasks.\n"
            "2. Valid Job Safety Analysis (JSA) & Work Permit required before high-risk execution.\n"
            "3. Apply LOTO & isolation verification prior to maintenance work.\n"
            "4. Renew competency assessment & medical clearance prior to expiry date."
        ),
    },
    {
        "code": "TPL-CONTRACTOR",
        "name": "Contractor / Visitor Site Permit (Portrait)",
        "card_type": "CONTRACTOR_PERMIT",
        "orientation": "PORTRAIT",
        "primary_color": "#334155",
        "accent_color": "#0EA5E9",
        "badge_label": "CONTRACTOR",
        "company_title": "PT MINING OPERATIONS INDONESIA",
        "company_subtitle": "Contractor & Partner Site Access Permit",
        "authority_title": "Site HSE & Security Coordinator",
        "back_terms": (
            "1. Valid only for assigned contractor work zones and project duration.\n"
            "2. Must attend site safety induction and comply with all golden safety rules.\n"
            "3. Return this permit card to Security Gate upon contract completion."
        ),
    },
]

PERMIT_UNITS = [
    # SIMPER Vehicles
    ("LV-4X4", "Light Vehicle 4x4 (Toyota Hilux / Triton)", "SIMPER_VEHICLE", "Operational site 4WD pickup & double cabin"),
    ("BUS-30", "Crew Transport Bus (30-Seat)", "SIMPER_VEHICLE", "Employee shuttle & shift change bus"),
    ("DT-HD785", "Off-Highway Dump Truck (Komatsu HD785)", "SIMPER_VEHICLE", "Heavy mining haul truck"),
    ("DT-ADT40", "Articulated Dump Truck (40T)", "SIMPER_VEHICLE", "Pit overburden & hauling ADT"),
    ("WT-20KL", "Water Truck / Fuel Truck (20 KL)", "SIMPER_VEHICLE", "Road dust suppression & fuel bowser"),
    # KIMPER Equipment & High-Risk Competencies
    ("EX-PC400", "Hydraulic Excavator (PC400 / 349D)", "KIMPER_EQUIPMENT", "Heavy mining loading excavator"),
    ("DZ-D85", "Bulldozer (Komatsu D85 / D155)", "KIMPER_EQUIPMENT", "Dozing & pit grading equipment"),
    ("CR-50T", "Mobile Crane (50 Ton)", "KIMPER_EQUIPMENT", "Heavy lifting & rigging operations"),
    ("FL-5T", "Forklift (5 Ton Warehouse/Workshop)", "KIMPER_EQUIPMENT", "Material handling forklift"),
    ("WAH-L2", "Working at Height (WAH Level 2)", "KIMPER_EQUIPMENT", "Elevated work >1.8m with full body harness"),
    ("CSE-01", "Confined Space Entry (CSE)", "KIMPER_EQUIPMENT", "Authorized confined space entry & gas test"),
    ("LOTO-EL", "Electrical Isolation & LOTO", "KIMPER_EQUIPMENT", "Authorized electrical lockout/tagout"),
    # Access Zones
    ("ZONE-PIT", "Active Mining Pit & Hauling Road", "ACCESS_ZONE", "High-risk operational pit zone"),
    ("ZONE-WS", "Heavy Equipment Workshop & Bay", "ACCESS_ZONE", "Maintenance workshop & lube bay"),
    ("ZONE-PROC", "Coal / Ore Processing Plant", "ACCESS_ZONE", "Crushing & conveyor plant area"),
    ("ZONE-OFF", "Site Admin Office & Training Center", "ACCESS_ZONE", "Office and induction zone"),
    ("ZONE-CAMP", "Mess Camp & Catering Area", "ACCESS_ZONE", "Accommodation & dining hall"),
]


def _ensure_demo_photo(filename: str, bg_hex: str, accent_hex: str, label: str) -> str:
    photos_dir = get_settings().upload_path / "photos"
    photos_dir.mkdir(parents=True, exist_ok=True)
    out = photos_dir / filename
    if not out.exists():
        img = Image.new("RGB", (450, 600), bg_hex)
        draw = ImageDraw.Draw(img)
        # Clean studio portrait silhouette with safety helmet accent
        draw.rectangle([0, 440, 450, 600], fill=accent_hex)
        draw.ellipse([135, 130, 315, 310], fill="#F1F5F9")
        draw.chord([125, 105, 325, 225], 180, 360, fill="#F59E0B")
        draw.rectangle([118, 165, 332, 180], fill="#D97706")
        draw.chord([65, 320, 385, 620], 180, 360, fill="#0F172A")
        draw.rectangle([185, 455, 265, 490], fill="#FFFFFF")
        draw.text((196, 466), label[:6], fill="#0F172A")
        img.save(out, format="JPEG", quality=90)
    return f"/uploads/photos/{filename}"


def seed_all(db: Session) -> None:
    # 1. Sites & Departments
    sites_data = [
        ("SITE-KLM", "Kalimantan Main Pit", "East Kalimantan"),
        ("SITE-SUL", "Sulawesi Nickel Site", "Central Sulawesi"),
        ("HQ-JKT", "Jakarta Head Office", "DKI Jakarta"),
    ]
    sites_map = {}
    for code, name, region in sites_data:
        obj = db.query(Site).filter(Site.code == code).first()
        if not obj:
            obj = Site(code=code, name=name, region=region)
            db.add(obj)
            db.flush()
        sites_map[code] = obj

    depts_data = [
        ("OPS", "Mining Operations"),
        ("PLANT", "Plant & Heavy Equipment"),
        ("HSE", "Health, Safety & Environment"),
        ("HRGA", "HR & General Affairs"),
        ("CONT", "Contractor Partner"),
    ]
    depts_map = {}
    for code, name in depts_data:
        obj = db.query(Department).filter(Department.code == code).first()
        if not obj:
            obj = Department(code=code, name=name)
            db.add(obj)
            db.flush()
        depts_map[code] = obj

    # 2. Permissions & Roles
    perm_map = {}
    for code, desc in PERMISSIONS:
        p = db.query(Permission).filter(Permission.code == code).first()
        if not p:
            p = Permission(code=code, description=desc)
            db.add(p)
            db.flush()
        perm_map[code] = p

    role_map = {}
    for rcode, (rname, rdesc, perm_codes) in ROLES.items():
        r = db.query(Role).filter(Role.code == rcode).first()
        if not r:
            r = Role(code=rcode, name=rname, description=rdesc, is_system=True)
            db.add(r)
            db.flush()
        existing_pids = {
            rp.permission_id for rp in db.query(RolePermission).filter(RolePermission.role_id == r.id).all()
        }
        for pc in perm_codes:
            if perm_map[pc].id not in existing_pids:
                db.add(RolePermission(role_id=r.id, permission_id=perm_map[pc].id))
        role_map[rcode] = r
    db.flush()

    # 3. Demo Users
    pwd_hash = hash_password("password123")
    users_spec = [
        ("ADM-001", "System Administrator", "admin@mining.co.id", "0811-1000-001", "System Admin", "PT Mining Operations Indonesia", "SITE-KLM", "HRGA", "ADMIN"),
        ("HSE-001", "Ir. Rendra Pratama", "hse.manager@mining.co.id", "0811-2000-001", "HSE Manager / KTT", "PT Mining Operations Indonesia", "SITE-KLM", "HSE", "HSE_MANAGER"),
        ("PRM-001", "Dewi Lestari", "permit.officer@mining.co.id", "0811-3000-001", "Safety & Permit Officer", "PT Mining Operations Indonesia", "SITE-KLM", "HSE", "PERMIT_OFFICER"),
        ("EMP-001", "Ahmad Fauzi", "employee@mining.co.id", "0812-4000-001", "Senior Dump Truck Operator", "PT Mining Operations Indonesia", "SITE-KLM", "OPS", "EMPLOYEE"),
        ("EMP-002", "Siti Rahmawati", "operator@mining.co.id", "0812-4000-002", "Crane & Heavy Equipment Operator", "PT Mining Operations Indonesia", "SITE-KLM", "PLANT", "EMPLOYEE"),
    ]
    user_map = {}
    for emp_code, name, email, phone, pos, comp, scode, dcode, rcode in users_spec:
        u = db.query(User).filter(User.email == email).first()
        if not u:
            u = User(
                employee_code=emp_code,
                full_name=name,
                email=email,
                phone=phone,
                position_title=pos,
                company_name=comp,
                password_hash=pwd_hash,
                site_id=sites_map[scode].id,
                department_id=depts_map[dcode].id,
                is_active=True,
            )
            db.add(u)
            db.flush()
        if not db.query(UserRole).filter(UserRole.user_id == u.id, UserRole.role_id == role_map[rcode].id).first():
            db.add(UserRole(user_id=u.id, role_id=role_map[rcode].id, scope_site_id=u.site_id))
        user_map[email] = u
    db.flush()

    # 4. Card Templates
    tpl_map = {}
    for spec in CARD_TEMPLATES:
        t = db.query(CardTemplate).filter(CardTemplate.code == spec["code"]).first()
        if not t:
            t = CardTemplate(**spec, is_active=True)
            db.add(t)
            db.flush()
        tpl_map[spec["code"]] = t

    # 5. Master Permit Units
    for ucode, uname, ucat, udesc in PERMIT_UNITS:
        if not db.query(PermitUnit).filter(PermitUnit.code == ucode).first():
            db.add(
                PermitUnit(
                    code=ucode,
                    name=uname,
                    unit_category=ucat,
                    description=udesc,
                    is_active=True,
                )
            )
    db.flush()

    # 6. Sample Permit, SIMPER, KIMPER & Contractor Cards (with real demo photos!)
    if db.query(PermitCard).count() == 0:
        today = date.today()
        now = datetime.now(timezone.utc)
        hse = user_map["hse.manager@mining.co.id"]
        officer = user_map["permit.officer@mining.co.id"]
        emp1 = user_map["employee@mining.co.id"]
        emp2 = user_map["operator@mining.co.id"]

        p_ahmad = _ensure_demo_photo("demo_ahmad.jpg", "#DBEAFE", "#1E3A8A", "EMP001")
        p_siti = _ensure_demo_photo("demo_siti.jpg", "#FEF3C7", "#9A3412", "EMP002")
        p_hendra = _ensure_demo_photo("demo_hendra.jpg", "#D1FAE5", "#065F46", "EMP008")
        p_kont = _ensure_demo_photo("demo_contractor.jpg", "#E2E8F0", "#334155", "CTR012")

        samples = [
            PermitCard(
                card_number=f"PRM-{today.strftime('%Y%m')}-0001",
                card_type="MINE_PERMIT",
                template_id=tpl_map["TPL-PERMIT"].id,
                holder_user_id=emp1.id,
                requested_by_id=officer.id,
                approved_by_id=hse.id,
                site_id=sites_map["SITE-KLM"].id,
                department_id=depts_map["OPS"].id,
                holder_name="Ahmad Fauzi",
                employee_code="EMP-001",
                company_name="PT Mining Operations Indonesia",
                position_title="Senior Dump Truck Operator",
                blood_type="O+",
                emergency_contact="0812-5555-0101 (Spouse)",
                photo_path=p_ahmad,
                authorized_units=["Site Induction Passed", "Basic First Aid"],
                access_zones=["Active Mining Pit", "Workshop", "Camp Mess"],
                medical_check_date=today - timedelta(days=30),
                theory_score=94,
                practical_score=92,
                request_date=today - timedelta(days=20),
                request_time="08:30",
                issue_date=today - timedelta(days=19),
                expiry_date=today + timedelta(days=346),
                status="ISSUED",
                approved_at=now,
                approval_notes="MCU Fit & Safety Induction Verified.",
            ),
            PermitCard(
                card_number=f"SMP-{today.strftime('%Y%m')}-0001",
                card_type="SIMPER",
                template_id=tpl_map["TPL-SIMPER"].id,
                holder_user_id=emp1.id,
                requested_by_id=officer.id,
                approved_by_id=hse.id,
                site_id=sites_map["SITE-KLM"].id,
                department_id=depts_map["OPS"].id,
                holder_name="Ahmad Fauzi",
                employee_code="EMP-001",
                company_name="PT Mining Operations Indonesia",
                position_title="Senior Dump Truck Operator",
                blood_type="O+",
                emergency_contact="0812-5555-0101 (Spouse)",
                photo_path=p_ahmad,
                sim_polisi_class="SIM B2 Umum",
                sim_polisi_number="8904-1203-004512",
                authorized_units=[
                    "LV-4X4 — Light Vehicle 4x4 (Toyota Hilux / Triton)",
                    "DT-HD785 — Off-Highway Dump Truck (Komatsu HD785)",
                    "DT-ADT40 — Articulated Dump Truck (40T)",
                ],
                access_zones=["Active Mining Pit", "Hauling Road", "Workshop"],
                restrictions="Mandatory corrective lenses for night shift.",
                medical_check_date=today - timedelta(days=30),
                theory_score=92,
                practical_score=95,
                request_date=today - timedelta(days=10),
                request_time="09:15",
                issue_date=today - timedelta(days=9),
                expiry_date=today + timedelta(days=18),  # Expiring soon demo!
                status="ISSUED",
                approved_at=now,
                approval_notes="Passed defensive driving & pit practical assessment.",
            ),
            PermitCard(
                card_number=f"KMP-{today.strftime('%Y%m')}-0001",
                card_type="KIMPER",
                template_id=tpl_map["TPL-KIMPER"].id,
                holder_user_id=emp2.id,
                requested_by_id=officer.id,
                approved_by_id=hse.id,
                site_id=sites_map["SITE-KLM"].id,
                department_id=depts_map["PLANT"].id,
                holder_name="Siti Rahmawati",
                employee_code="EMP-002",
                company_name="PT Mining Operations Indonesia",
                position_title="Crane & Heavy Equipment Operator",
                blood_type="A+",
                emergency_contact="0813-7777-0202 (Family)",
                photo_path=p_siti,
                sio_certificate_number="SIO-KEMNAKER-CR50-2025-881",
                authorized_units=[
                    "CR-50T — Mobile Crane (50 Ton)",
                    "FL-5T — Forklift (5 Ton Warehouse/Workshop)",
                    "WAH-L2 — Working at Height (WAH Level 2)",
                ],
                access_zones=["Workshop", "Processing Plant", "Active Mining Pit"],
                medical_check_date=today - timedelta(days=15),
                theory_score=96,
                practical_score=94,
                request_date=today - timedelta(days=5),
                request_time="10:00",
                issue_date=today - timedelta(days=4),
                expiry_date=today + timedelta(days=361),
                status="ISSUED",
                approved_at=now,
                approval_notes="Valid SIO Kemnaker verified.",
            ),
            PermitCard(
                card_number=f"CTR-{today.strftime('%Y%m')}-0001",
                card_type="CONTRACTOR_PERMIT",
                template_id=tpl_map["TPL-CONTRACTOR"].id,
                holder_user_id=None,
                requested_by_id=officer.id,
                approved_by_id=None,
                site_id=sites_map["SITE-KLM"].id,
                department_id=depts_map["CONT"].id,
                holder_name="Budi Hartono",
                employee_code="CTR-2026-012",
                company_name="PT Trakindo Service Partner",
                position_title="Field Service Technician",
                blood_type="B+",
                emergency_contact="0811-8888-9090 (PIC Contractor)",
                photo_path=p_kont,
                authorized_units=["LOTO-EL — Electrical Isolation & LOTO", "WAH-L2 — Working at Height"],
                access_zones=["Workshop", "Office"],
                medical_check_date=today - timedelta(days=3),
                theory_score=88,
                practical_score=90,
                request_date=today,
                request_time="08:45",
                issue_date=today,
                expiry_date=today + timedelta(days=90),
                status="PENDING_APPROVAL",
            ),
        ]
        for sc in samples:
            db.add(sc)

    db.commit()


if __name__ == "__main__":
    with SessionLocal() as session:
        seed_all(session)
    print("MinePass Permit, SIMPER & KIMPER database seeded successfully.")
