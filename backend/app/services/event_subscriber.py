import logging
import secrets
import threading
import uuid
from datetime import date, timedelta
from typing import Any, Dict, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.event_bus import publish_event, start_event_subscriber
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.events import EventInbox
from mining_events import StreamConsumer
from app.models.cards import CardTemplate, PermitCard
from app.models.masters import Department, Site
from app.models.rbac import Role, User, UserRole

log = logging.getLogger("permit.event_subscriber")

FTW_HOLD_PREFIX = "[AUTO-FTW-HOLD]"


def _next_card_number(db: Session, card_type: str) -> str:
    prefix_map = {
        "MINE_PERMIT": "MP",
        "SIMPER": "SMP",
        "KIMPER": "KMP",
        "CONTRACTOR_PERMIT": "CP",
    }
    pfx = f"{prefix_map.get(card_type, 'CRD')}-{date.today().strftime('%Y%m')}-"
    existing = db.query(PermitCard.card_number).filter(PermitCard.card_number.like(f"{pfx}%")).all()
    max_seq = 0
    for (num,) in existing:
        try:
            max_seq = max(max_seq, int(num.split("-")[-1]))
        except ValueError:
            pass
    return f"{pfx}{max_seq + 1:04d}"


def _resolve_or_create_holder(
    db: Session,
    email: Optional[str],
    employee_code: Optional[str],
    full_name: str,
    position_title: str,
    phone: Optional[str] = None,
    site_code: Optional[str] = None,
    department_code: Optional[str] = None,
) -> User:
    email_clean = (email or "").strip().lower()
    code_clean = (employee_code or "").strip().upper()
    conds = []
    if email_clean:
        conds.append(User.email == email_clean)
    if code_clean:
        conds.append(User.employee_code == code_clean)
    if conds:
        existing = db.query(User).filter(or_(*conds)).first()
        if existing:
            return existing

    site = db.query(Site).filter(Site.code == site_code).first() if site_code else None
    if not site:
        site = db.query(Site).first()
    dept = db.query(Department).filter(Department.code == department_code).first() if department_code else None
    if not dept:
        dept = db.query(Department).first()

    gen_code = code_clean or f"NEW-{uuid.uuid4().hex[:5].upper()}"
    gen_email = email_clean or f"{gen_code.lower()}@mining.co.id"

    user = User(
        employee_code=gen_code,
        full_name=(full_name or gen_email).strip(),
        email=gen_email,
        phone=phone,
        position_title=position_title or "Site Employee",
        company_name="PT Mining Operations Indonesia",
        password_hash=hash_password(secrets.token_urlsafe(24)),
        site_id=site.id if site else None,
        department_id=dept.id if dept else None,
        is_active=True,
    )
    db.add(user)
    db.flush()
    emp_role = db.query(Role).filter(Role.code == "EMPLOYEE").first()
    if emp_role:
        db.add(UserRole(user_id=user.id, role_id=emp_role.id))
    db.flush()
    return user


def _handle_candidate_hired(db: Session, payload: Dict[str, Any]) -> None:
    app_num = payload.get("application_number") or payload.get("candidate_id") or "NEW-HIRE"

    holder = _resolve_or_create_holder(
        db,
        email=payload.get("email"),
        employee_code=payload.get("employee_code"),
        full_name=payload.get("full_name") or "New Hire",
        position_title=payload.get("position_title") or "Site Employee",
        phone=payload.get("phone"),
        site_code=payload.get("site_code"),
        department_code=payload.get("department_code"),
    )
    tpl = (
        db.query(CardTemplate)
        .filter(CardTemplate.card_type == "MINE_PERMIT", CardTemplate.is_active.is_(True))
        .first()
    )

    today = date.today()
    card = PermitCard(
        card_number=_next_card_number(db, "MINE_PERMIT"),
        card_type="MINE_PERMIT",
        template_id=tpl.id if tpl else None,
        holder_user_id=holder.id,
        requested_by_id=holder.id,
        site_id=holder.site_id,
        department_id=holder.department_id,
        holder_name=holder.full_name,
        employee_code=holder.employee_code,
        company_name="PT Mining Operations Indonesia",
        position_title=holder.position_title or "Site Employee",
        authorized_units=[],
        access_zones=["OFFICE", "CAMP", "INDUCTION_AREA"],
        restrictions="Awaiting Safety Induction & Photo Upload",
        request_date=today,
        request_time="08:00",
        issue_date=today,
        expiry_date=today + timedelta(days=365),
        status="PENDING_APPROVAL",
        approval_notes=(
            f"Auto-created induction Mine Permit via Redis Stream from TalentFlow "
            f"(Offer: {payload.get('offer_number') or '-'}, MPR: {payload.get('mpr_number') or '-'})."
        ),
    )
    db.add(card)
    db.flush()
    log.info("Queued Induction Mine Permit %s for %s", card.card_number, holder.full_name)


def _handle_ftw_status_updated(db: Session, payload: Dict[str, Any]) -> None:
    sub_num = payload.get("submission_number") or "FTW"
    fitness = (payload.get("fitness_status") or "").upper()
    review = (payload.get("review_status") or "").upper()
    email = (payload.get("employee_email") or "").strip().lower()
    emp_code = (payload.get("employee_code") or "").strip().upper()

    user_ids = []
    conds = []
    if email:
        conds.append(User.email == email)
    if emp_code:
        conds.append(User.employee_code == emp_code)
    if conds:
        user_ids = [u.id for u in db.query(User).filter(or_(*conds)).all()]

    card_conds = []
    if user_ids:
        card_conds.append(PermitCard.holder_user_id.in_(user_ids))
    if emp_code:
        card_conds.append(PermitCard.employee_code == emp_code)
    if not card_conds:
        return

    is_cleared = review == "CLEARED_TO_WORK" or (fitness == "FIT" and review in ("", "NOT_REQUIRED", "CLEARED_TO_WORK"))
    is_unsafe = (fitness == "UNFIT" and review != "CLEARED_TO_WORK") or review in ("SENT_TO_CLINIC", "REST_REQUIRED")

    if is_unsafe:
        active_cards = (
            db.query(PermitCard)
            .filter(
                or_(*card_conds),
                PermitCard.card_type.in_(["SIMPER", "KIMPER"]),
                PermitCard.status == "ISSUED",
            )
            .all()
        )
        suspended_nums = []
        flags_str = ", ".join(payload.get("risk_flags") or []) or "FATIGUE/MEDICAL"
        for card in active_cards:
            card.status = "SUSPENDED"
            card.approval_notes = (
                f"{FTW_HOLD_PREFIX} Auto-suspended via Redis Pub/Sub: Fit-To-Work {sub_num} "
                f"status={fitness}/{review} (flags: {flags_str})."
            )
            suspended_nums.append(card.card_number)
        if suspended_nums:
            db.commit()
            log.warning("Auto-suspended SIMPER/KIMPER %s due to FTW %s UNFIT", suspended_nums, sub_num)
            publish_event(
                "permit.card.auto_suspended",
                source="permit-card-app",
                payload={
                    "submission_number": sub_num,
                    "employee_name": payload.get("employee_name"),
                    "employee_code": emp_code,
                    "suspended_cards": suspended_nums,
                    "reason": f"FTW {fitness}/{review} ({flags_str})",
                },
            )
    elif is_cleared:
        held_cards = (
            db.query(PermitCard)
            .filter(
                or_(*card_conds),
                PermitCard.card_type.in_(["SIMPER", "KIMPER"]),
                PermitCard.status == "SUSPENDED",
                PermitCard.approval_notes.ilike(f"{FTW_HOLD_PREFIX}%"),
            )
            .all()
        )
        restored_nums = []
        for card in held_cards:
            card.status = "ISSUED"
            card.approval_notes = (
                f"[AUTO-FTW-CLEARED] Restored via Redis Pub/Sub after Fit-To-Work clearance {sub_num}."
            )
            restored_nums.append(card.card_number)
        if restored_nums:
            db.commit()
            log.info("Auto-restored SIMPER/KIMPER %s after FTW %s cleared", restored_nums, sub_num)
            publish_event(
                "permit.card.auto_restored",
                source="permit-card-app",
                payload={
                    "submission_number": sub_num,
                    "employee_name": payload.get("employee_name"),
                    "employee_code": emp_code,
                    "restored_cards": restored_nums,
                },
            )


def handle_permit_event(event_type: str, envelope: Dict[str, Any]) -> None:
    payload = envelope.get("payload") or {}
    db = SessionLocal()
    try:
        if event_type == "ftw.status.updated":
            _handle_ftw_status_updated(db, payload)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def start_permit_event_subscriber(stop_event: threading.Event) -> threading.Thread:
    return start_event_subscriber(
        event_types=[
            "ftw.status.updated",
        ],
        handler=handle_permit_event,
        stop_event=stop_event,
        service_name="permit-card-app",
    )


def handle_permit_hire(env: Dict[str, Any], db: Session) -> None:
    """Stream consumer handler (mining-platform-events). The consumer commits with the inbox row."""
    _handle_candidate_hired(db, env.get("data") or {})


def start_permit_hire_consumer(stop_event: threading.Event) -> threading.Thread:
    import os

    consumer = StreamConsumer(
        group="minepass",
        consumer_name=f"minepass-{os.getpid()}",
        session_factory=SessionLocal,
        inbox_model=EventInbox,
        handlers={"recruitment.candidate.hired": handle_permit_hire},
        redis_url=os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0"),
        stop_event=stop_event,
    )
    t = threading.Thread(target=consumer.run_forever, name="stream-minepass-hire", daemon=True)
    t.start()
    return t
