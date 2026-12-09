from datetime import date, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_permission
from app.db.session import get_db
from app.models import CardTemplate, PermitCard, User

router = APIRouter()


@router.get("/analytics/overview")
def get_analytics_overview(
    _: User = Depends(require_permission("dashboard:view", "card:view_all", "card:approve", "card:issue")),
    db: Session = Depends(get_db),
):
    today = date.today()
    soon_cutoff = today + timedelta(days=30)

    cards = (
        db.query(PermitCard)
        .options(joinedload(PermitCard.site), joinedload(PermitCard.department))
        .order_by(PermitCard.expiry_date.asc())
        .all()
    )

    active_issued = sum(1 for c in cards if c.status == "ISSUED" and c.expiry_date >= today)
    pending_approval = sum(1 for c in cards if c.status == "PENDING_APPROVAL")
    expiring_soon = sum(1 for c in cards if c.status == "ISSUED" and today <= c.expiry_date <= soon_cutoff)
    expired_or_revoked = sum(
        1 for c in cards if c.status in ("SUSPENDED", "REVOKED") or (c.status == "ISSUED" and c.expiry_date < today)
    )
    active_templates = db.query(CardTemplate).filter(CardTemplate.is_active.is_(True)).count()

    type_counts: dict[str, int] = {
        "MINE_PERMIT": 0,
        "SIMPER": 0,
        "KIMPER": 0,
        "CONTRACTOR_PERMIT": 0,
    }
    for c in cards:
        type_counts[c.card_type] = type_counts.get(c.card_type, 0) + 1

    expiring_list = [
        {
            "id": c.id,
            "card_number": c.card_number,
            "card_type": c.card_type,
            "holder_name": c.holder_name,
            "employee_code": c.employee_code,
            "department_name": c.department.name if c.department else "-",
            "site_name": c.site.name if c.site else "-",
            "expiry_date": c.expiry_date.isoformat(),
            "days_remaining": (c.expiry_date - today).days,
            "status": c.status,
        }
        for c in cards
        if c.status == "ISSUED" and c.expiry_date <= soon_cutoff
    ][:8]

    pending_list = [
        {
            "id": c.id,
            "card_number": c.card_number,
            "card_type": c.card_type,
            "holder_name": c.holder_name,
            "employee_code": c.employee_code,
            "company_name": c.company_name,
            "request_date": c.request_date.isoformat(),
            "request_time": c.request_time,
        }
        for c in cards
        if c.status == "PENDING_APPROVAL"
    ][:8]

    return {
        "kpis": {
            "total_cards": len(cards),
            "active_issued": active_issued,
            "pending_approval": pending_approval,
            "expiring_soon": expiring_soon,
            "expired_or_revoked": expired_or_revoked,
            "active_templates": active_templates,
        },
        "by_type": [{"card_type": k, "count": v} for k, v in type_counts.items()],
        "expiring_soon_cards": expiring_list,
        "pending_cards": pending_list,
    }


@router.get("/search")
def global_search(
    q: str = Query(min_length=1),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    like = f"%{q.strip()}%"
    results = []

    for c in (
        db.query(PermitCard)
        .filter(
            or_(
                PermitCard.card_number.ilike(like),
                PermitCard.holder_name.ilike(like),
                PermitCard.employee_code.ilike(like),
                PermitCard.company_name.ilike(like),
            )
        )
        .order_by(PermitCard.created_at.desc())
        .limit(6)
        .all()
    ):
        results.append(
            {
                "type": c.card_type,
                "target_tab": "cards",
                "title": f"{c.card_number} — {c.holder_name}",
                "subtitle": f"{c.employee_code} • {c.status} • Exp: {c.expiry_date.isoformat()}",
                "term": c.card_number,
            }
        )

    for t in (
        db.query(CardTemplate)
        .filter(or_(CardTemplate.code.ilike(like), CardTemplate.name.ilike(like)))
        .limit(4)
        .all()
    ):
        results.append(
            {
                "type": "TEMPLATE",
                "target_tab": "templates",
                "title": f"{t.code} — {t.name}",
                "subtitle": f"{t.card_type} • {t.orientation}",
                "term": t.code,
            }
        )

    return {"items": results[:10]}
