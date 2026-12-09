import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import HTMLResponse, StreamingResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_user_permissions, require_permission
from app.db.session import get_db
from app.models import CardTemplate, Department, PermitCard, Site, User
from app.schemas.cards import (
    CardApproveRequest,
    CardStatusUpdate,
    CardTemplateCreate,
    CardTemplateOut,
    CardTemplateUpdate,
    PermitCardOut,
)
from app.schemas.common import PaginatedResponse, paginate
from app.services.card_render_service import render_permit_card_html
from app.services.upload_service import save_card_photo, save_supporting_doc

router = APIRouter()

CARD_PREFIX_MAP = {
    "MINE_PERMIT": "PRM",
    "SIMPER": "SMP",
    "KIMPER": "KMP",
    "CONTRACTOR_PERMIT": "CTR",
}


def _next_card_number(db: Session, card_type: str, issue_dt: date) -> str:
    code = CARD_PREFIX_MAP.get(card_type, "CRD")
    prefix = f"{code}-{issue_dt.strftime('%Y%m')}-"
    existing = db.query(PermitCard.card_number).filter(PermitCard.card_number.like(f"{prefix}%")).all()
    max_seq = 0
    for (num,) in existing:
        try:
            max_seq = max(max_seq, int(num.split("-")[-1]))
        except ValueError:
            pass
    return f"{prefix}{max_seq + 1:04d}"


def _parse_json_list(raw: Optional[str]) -> list[str]:
    if not raw:
        return []
    raw = raw.strip()
    if not raw:
        return []
    if raw.startswith("["):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return [part.strip() for part in raw.split(",") if part.strip()]


def _serialize_card(c: PermitCard) -> dict:
    today = date.today()
    days_rem = (c.expiry_date - today).days
    if c.status != "ISSUED":
        validity_state = "INACTIVE"
    elif days_rem < 0:
        validity_state = "EXPIRED"
    elif days_rem <= 30:
        validity_state = "EXPIRING_SOON"
    else:
        validity_state = "ACTIVE"

    tpl_dict = None
    if c.template:
        tpl_dict = {
            "id": c.template.id,
            "code": c.template.code,
            "name": c.template.name,
            "card_type": c.template.card_type,
            "orientation": c.template.orientation,
            "primary_color": c.template.primary_color,
            "accent_color": c.template.accent_color,
            "badge_label": c.template.badge_label,
            "company_title": c.template.company_title,
            "company_subtitle": c.template.company_subtitle,
            "authority_title": c.template.authority_title,
            "back_terms": c.template.back_terms,
            "is_active": c.template.is_active,
        }

    return {
        "id": c.id,
        "card_number": c.card_number,
        "card_type": c.card_type,
        "template_id": c.template_id,
        "template": tpl_dict,
        "holder_user_id": c.holder_user_id,
        "requested_by_id": c.requested_by_id,
        "requested_by_name": c.requested_by.full_name if c.requested_by else "-",
        "approved_by_name": c.approved_by.full_name if c.approved_by else None,
        "site_id": c.site_id,
        "site_name": c.site.name if c.site else None,
        "department_id": c.department_id,
        "department_name": c.department.name if c.department else None,
        "holder_name": c.holder_name,
        "employee_code": c.employee_code,
        "company_name": c.company_name,
        "position_title": c.position_title,
        "blood_type": c.blood_type,
        "emergency_contact": c.emergency_contact,
        "photo_path": c.photo_path,
        "supporting_doc_path": c.supporting_doc_path,
        "sim_polisi_number": c.sim_polisi_number,
        "sim_polisi_class": c.sim_polisi_class,
        "sio_certificate_number": c.sio_certificate_number,
        "authorized_units": c.authorized_units or [],
        "access_zones": c.access_zones or [],
        "restrictions": c.restrictions,
        "medical_check_date": c.medical_check_date,
        "theory_score": c.theory_score,
        "practical_score": c.practical_score,
        "request_date": c.request_date,
        "request_time": c.request_time,
        "issue_date": c.issue_date,
        "expiry_date": c.expiry_date,
        "validity_state": validity_state,
        "days_remaining": days_rem,
        "status": c.status,
        "approved_at": c.approved_at,
        "approval_notes": c.approval_notes,
        "created_at": c.created_at,
    }


def _load_card(db: Session, card_id: str) -> Optional[PermitCard]:
    return (
        db.query(PermitCard)
        .options(
            joinedload(PermitCard.template),
            joinedload(PermitCard.requested_by),
            joinedload(PermitCard.approved_by),
            joinedload(PermitCard.site),
            joinedload(PermitCard.department),
        )
        .filter(PermitCard.id == card_id)
        .first()
    )


# ─── MASTER CARD TEMPLATES ───────────────────────────────────────────────────

@router.get("/templates", response_model=PaginatedResponse[CardTemplateOut])
def list_templates(
    card_type: Optional[str] = None,
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(CardTemplate)
    if card_type:
        q = q.filter(CardTemplate.card_type == card_type)
    if is_active is not None:
        q = q.filter(CardTemplate.is_active == is_active)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(CardTemplate.code.ilike(like), CardTemplate.name.ilike(like)))
    total = q.count()
    items = q.order_by(CardTemplate.card_type.asc(), CardTemplate.name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate(items, total, page, page_size)


@router.post("/templates", response_model=CardTemplateOut, status_code=201)
def create_template(
    payload: CardTemplateCreate,
    _: User = Depends(require_permission("template:manage")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(CardTemplate).filter(CardTemplate.code == code).first():
        raise HTTPException(status_code=409, detail=f"Template code '{code}' already exists.")
    tpl = CardTemplate(
        code=code,
        name=payload.name.strip(),
        card_type=payload.card_type,
        orientation=payload.orientation,
        primary_color=payload.primary_color.strip(),
        accent_color=payload.accent_color.strip(),
        badge_label=payload.badge_label.strip(),
        company_title=payload.company_title.strip(),
        company_subtitle=payload.company_subtitle.strip(),
        authority_title=payload.authority_title.strip(),
        back_terms=payload.back_terms.strip(),
        is_active=payload.is_active,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return tpl


@router.patch("/templates/{template_id}", response_model=CardTemplateOut)
def update_template(
    template_id: str,
    payload: CardTemplateUpdate,
    _: User = Depends(require_permission("template:manage")),
    db: Session = Depends(get_db),
):
    tpl = db.query(CardTemplate).filter(CardTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Card template not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(tpl, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    db.refresh(tpl)
    return tpl


# ─── PERMIT / SIMPER / KIMPER CARDS ──────────────────────────────────────────

@router.get("/cards", response_model=PaginatedResponse[PermitCardOut])
def list_cards(
    scope: str = Query(default="all", pattern="^(all|mine)$"),
    card_type: Optional[str] = None,
    status: Optional[str] = None,
    validity: Optional[str] = Query(default=None, pattern="^(ACTIVE|EXPIRING_SOON|EXPIRED)$"),
    site_id: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perms = get_user_permissions(db, current_user)
    can_view_all = "*" in perms or "card:view_all" in perms or "card:approve" in perms or "card:issue" in perms

    q = db.query(PermitCard).options(
        joinedload(PermitCard.template),
        joinedload(PermitCard.requested_by),
        joinedload(PermitCard.approved_by),
        joinedload(PermitCard.site),
        joinedload(PermitCard.department),
    )

    if scope == "mine" or not can_view_all:
        q = q.filter(
            or_(
                PermitCard.holder_user_id == current_user.id,
                PermitCard.requested_by_id == current_user.id,
            )
        )

    if card_type:
        q = q.filter(PermitCard.card_type == card_type)
    if status:
        q = q.filter(PermitCard.status == status)
    if site_id:
        q = q.filter(PermitCard.site_id == site_id)
    if validity:
        today = date.today()
        if validity == "EXPIRED":
            q = q.filter(PermitCard.status == "ISSUED", PermitCard.expiry_date < today)
        elif validity == "EXPIRING_SOON":
            q = q.filter(
                PermitCard.status == "ISSUED",
                PermitCard.expiry_date >= today,
                PermitCard.expiry_date <= today + timedelta(days=30),
            )
        elif validity == "ACTIVE":
            q = q.filter(PermitCard.status == "ISSUED", PermitCard.expiry_date >= today)

    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                PermitCard.card_number.ilike(like),
                PermitCard.holder_name.ilike(like),
                PermitCard.employee_code.ilike(like),
                PermitCard.company_name.ilike(like),
            )
        )

    total = q.count()
    rows = q.order_by(PermitCard.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate([_serialize_card(c) for c in rows], total, page, page_size)


@router.post("/cards", response_model=PermitCardOut, status_code=201)
async def create_permit_card(
    card_type: str = Form(...),
    holder_name: str = Form(...),
    employee_code: str = Form(...),
    position_title: str = Form(...),
    company_name: str = Form(default="PT Mining Operations Indonesia"),
    template_id: Optional[str] = Form(default=None),
    holder_user_id: Optional[str] = Form(default=None),
    site_id: Optional[str] = Form(default=None),
    department_id: Optional[str] = Form(default=None),
    blood_type: Optional[str] = Form(default=None),
    emergency_contact: Optional[str] = Form(default=None),
    sim_polisi_number: Optional[str] = Form(default=None),
    sim_polisi_class: Optional[str] = Form(default=None),
    sio_certificate_number: Optional[str] = Form(default=None),
    authorized_units: Optional[str] = Form(default="[]"),
    access_zones: Optional[str] = Form(default="[]"),
    restrictions: Optional[str] = Form(default=None),
    medical_check_date: Optional[str] = Form(default=None),
    theory_score: Optional[int] = Form(default=None),
    practical_score: Optional[int] = Form(default=None),
    request_date: Optional[str] = Form(default=None),
    request_time: str = Form(default="08:00"),
    issue_date: Optional[str] = Form(default=None),
    expiry_date: Optional[str] = Form(default=None),
    photo: Optional[UploadFile] = File(default=None),
    supporting_doc: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(require_permission("card:create", "card:issue", "card:approve")),
    db: Session = Depends(get_db),
):
    if card_type not in CARD_PREFIX_MAP:
        raise HTTPException(status_code=422, detail="Invalid card_type. Must be MINE_PERMIT, SIMPER, KIMPER, or CONTRACTOR_PERMIT.")

    tpl = None
    if template_id:
        tpl = db.query(CardTemplate).filter(CardTemplate.id == template_id).first()
    if not tpl:
        tpl = (
            db.query(CardTemplate)
            .filter(CardTemplate.card_type == card_type, CardTemplate.is_active.is_(True))
            .first()
        )

    req_dt = date.fromisoformat(request_date) if request_date else date.today()
    iss_dt = date.fromisoformat(issue_date) if issue_date else req_dt
    exp_dt = date.fromisoformat(expiry_date) if expiry_date else iss_dt + timedelta(days=365)
    if exp_dt < iss_dt:
        raise HTTPException(status_code=422, detail="Expiry date cannot be earlier than issue date.")

    mcu_dt = date.fromisoformat(medical_check_date) if medical_check_date else None

    photo_url = await save_card_photo(photo) if photo and photo.filename else None
    doc_url = await save_supporting_doc(supporting_doc) if supporting_doc and supporting_doc.filename else None

    resolved_site = site_id or current_user.site_id
    if not resolved_site:
        first_site = db.query(Site).first()
        resolved_site = first_site.id if first_site else None
    resolved_dept = department_id or current_user.department_id
    if not resolved_dept:
        first_dept = db.query(Department).first()
        resolved_dept = first_dept.id if first_dept else None

    perms = get_user_permissions(db, current_user)
    auto_issue = "*" in perms or "card:approve" in perms

    card = PermitCard(
        card_number=_next_card_number(db, card_type, iss_dt),
        card_type=card_type,
        template_id=tpl.id if tpl else None,
        holder_user_id=holder_user_id or (current_user.id if not auto_issue else None),
        requested_by_id=current_user.id,
        approved_by_id=current_user.id if auto_issue else None,
        site_id=resolved_site,
        department_id=resolved_dept,
        holder_name=holder_name.strip(),
        employee_code=employee_code.strip().upper(),
        company_name=company_name.strip() or "PT Mining Operations Indonesia",
        position_title=position_title.strip(),
        blood_type=blood_type.strip().upper() if blood_type else None,
        emergency_contact=emergency_contact.strip() if emergency_contact else None,
        photo_path=photo_url,
        supporting_doc_path=doc_url,
        sim_polisi_number=sim_polisi_number.strip() if sim_polisi_number else None,
        sim_polisi_class=sim_polisi_class.strip() if sim_polisi_class else None,
        sio_certificate_number=sio_certificate_number.strip() if sio_certificate_number else None,
        authorized_units=_parse_json_list(authorized_units),
        access_zones=_parse_json_list(access_zones),
        restrictions=restrictions.strip() if restrictions else None,
        medical_check_date=mcu_dt,
        theory_score=theory_score,
        practical_score=practical_score,
        request_date=req_dt,
        request_time=(request_time or "08:00")[:5],
        issue_date=iss_dt,
        expiry_date=exp_dt,
        status="ISSUED" if auto_issue else "PENDING_APPROVAL",
        approved_at=datetime.now(timezone.utc) if auto_issue else None,
    )
    db.add(card)
    db.commit()
    return _serialize_card(_load_card(db, card.id))


@router.post("/cards/{card_id}/photo", response_model=PermitCardOut)
async def update_card_photo(
    card_id: str,
    photo: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = _load_card(db, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Permit card not found.")
    perms = get_user_permissions(db, current_user)
    can_manage = "*" in perms or "card:issue" in perms or "card:approve" in perms
    if not can_manage and card.requested_by_id != current_user.id:
        raise HTTPException(status_code=403, detail="You are not authorized to update this card's photo.")

    card.photo_path = await save_card_photo(photo)
    db.commit()
    return _serialize_card(_load_card(db, card.id))


@router.post("/cards/{card_id}/approve", response_model=PermitCardOut)
def approve_and_issue_card(
    card_id: str,
    payload: CardApproveRequest = CardApproveRequest(),
    current_user: User = Depends(require_permission("card:approve")),
    db: Session = Depends(get_db),
):
    card = _load_card(db, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Permit card not found.")
    if payload.issue_date:
        card.issue_date = payload.issue_date
    if payload.expiry_date:
        if payload.expiry_date < card.issue_date:
            raise HTTPException(status_code=422, detail="Expiry date cannot be earlier than issue date.")
        card.expiry_date = payload.expiry_date

    card.status = "ISSUED"
    card.approved_by_id = current_user.id
    card.approved_at = datetime.now(timezone.utc)
    if payload.approval_notes:
        card.approval_notes = payload.approval_notes.strip()
    db.commit()
    return _serialize_card(_load_card(db, card.id))


@router.post("/cards/{card_id}/status", response_model=PermitCardOut)
def change_card_status(
    card_id: str,
    payload: CardStatusUpdate,
    current_user: User = Depends(require_permission("card:approve")),
    db: Session = Depends(get_db),
):
    card = _load_card(db, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Permit card not found.")
    card.status = payload.status
    if payload.status == "ISSUED" and not card.approved_by_id:
        card.approved_by_id = current_user.id
        card.approved_at = datetime.now(timezone.utc)
    if payload.approval_notes is not None:
        card.approval_notes = payload.approval_notes.strip() or None
    db.commit()
    return _serialize_card(_load_card(db, card.id))


@router.get("/cards/export")
def export_cards_csv(
    card_type: Optional[str] = None,
    status: Optional[str] = None,
    _: User = Depends(require_permission("card:view_all", "card:issue", "card:approve")),
    db: Session = Depends(get_db),
):
    q = db.query(PermitCard).options(
        joinedload(PermitCard.site),
        joinedload(PermitCard.department),
        joinedload(PermitCard.approved_by),
    )
    if card_type:
        q = q.filter(PermitCard.card_type == card_type)
    if status:
        q = q.filter(PermitCard.status == status)
    rows = q.order_by(PermitCard.created_at.desc()).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Card Number",
            "Card Type",
            "Employee ID",
            "Holder Name",
            "Company",
            "Position",
            "Department",
            "Site",
            "SIM Polisi",
            "SIO / Cert",
            "Authorized Units",
            "Access Zones",
            "Issue Date",
            "Expiry Date",
            "Status",
            "Approved By",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.card_number,
                r.card_type,
                r.employee_code,
                r.holder_name,
                r.company_name,
                r.position_title,
                r.department.name if r.department else "",
                r.site.name if r.site else "",
                f"{r.sim_polisi_class or ''} {r.sim_polisi_number or ''}".strip(),
                r.sio_certificate_number or "",
                ", ".join(r.authorized_units or []),
                ", ".join(r.access_zones or []),
                r.issue_date.isoformat(),
                r.expiry_date.isoformat(),
                r.status,
                r.approved_by.full_name if r.approved_by else "",
            ]
        )
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="permit_cards_{date.today().isoformat()}.csv"'},
    )


@router.get("/cards/{card_id}", response_model=PermitCardOut)
def get_card(
    card_id: str,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = _load_card(db, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Permit card not found.")
    return _serialize_card(card)


@router.get("/cards/{card_id}/print", response_class=HTMLResponse)
def print_card_html(
    card_id: str,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = _load_card(db, card_id)
    if not card:
        raise HTTPException(status_code=404, detail="Permit card not found.")
    return HTMLResponse(content=render_permit_card_html(_serialize_card(card)))
