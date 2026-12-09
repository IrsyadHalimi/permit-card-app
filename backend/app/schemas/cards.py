from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, Field

CARD_TYPE_PATTERN = "^(MINE_PERMIT|SIMPER|KIMPER|CONTRACTOR_PERMIT)$"
ORIENTATION_PATTERN = "^(PORTRAIT|LANDSCAPE)$"
UNIT_CATEGORY_PATTERN = "^(SIMPER_VEHICLE|KIMPER_EQUIPMENT|ACCESS_ZONE)$"
CARD_STATUS_PATTERN = "^(PENDING_APPROVAL|ISSUED|SUSPENDED|REVOKED|REJECTED)$"
TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


# ─── CARD TEMPLATES ──────────────────────────────────────────────────────────

class CardTemplateCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=140)
    card_type: str = Field(pattern=CARD_TYPE_PATTERN)
    orientation: str = Field(default="PORTRAIT", pattern=ORIENTATION_PATTERN)
    primary_color: str = Field(default="#1E3A8A", max_length=20)
    accent_color: str = Field(default="#0284C7", max_length=20)
    badge_label: str = Field(default="MINE PERMIT", min_length=2, max_length=60)
    company_title: str = Field(default="PT MINING OPERATIONS INDONESIA", min_length=2, max_length=160)
    company_subtitle: str = Field(default="Health, Safety & Environment (HSE)", min_length=2, max_length=160)
    authority_title: str = Field(default="Kepala Teknik Tambang (KTT) / HSE Manager", min_length=2, max_length=140)
    back_terms: str = Field(min_length=5)
    is_active: bool = True


class CardTemplateUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=140)
    card_type: Optional[str] = Field(default=None, pattern=CARD_TYPE_PATTERN)
    orientation: Optional[str] = Field(default=None, pattern=ORIENTATION_PATTERN)
    primary_color: Optional[str] = Field(default=None, max_length=20)
    accent_color: Optional[str] = Field(default=None, max_length=20)
    badge_label: Optional[str] = Field(default=None, min_length=2, max_length=60)
    company_title: Optional[str] = Field(default=None, min_length=2, max_length=160)
    company_subtitle: Optional[str] = Field(default=None, min_length=2, max_length=160)
    authority_title: Optional[str] = Field(default=None, min_length=2, max_length=140)
    back_terms: Optional[str] = None
    is_active: Optional[bool] = None


class CardTemplateOut(BaseModel):
    id: str
    code: str
    name: str
    card_type: str
    orientation: str
    primary_color: str
    accent_color: str
    badge_label: str
    company_title: str
    company_subtitle: str
    authority_title: str
    back_terms: str
    is_active: bool

    model_config = {"from_attributes": True}


# ─── MASTER PERMIT UNITS / EQUIPMENT / ACCESS ZONES ──────────────────────────

class PermitUnitCreate(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=140)
    unit_category: str = Field(pattern=UNIT_CATEGORY_PATTERN)
    description: Optional[str] = None
    is_active: bool = True


class PermitUnitUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=140)
    unit_category: Optional[str] = Field(default=None, pattern=UNIT_CATEGORY_PATTERN)
    description: Optional[str] = None
    is_active: Optional[bool] = None


class PermitUnitOut(BaseModel):
    id: str
    code: str
    name: str
    unit_category: str
    description: Optional[str] = None
    is_active: bool

    model_config = {"from_attributes": True}


# ─── PERMIT / SIMPER / KIMPER CARDS ──────────────────────────────────────────

class CardApproveRequest(BaseModel):
    approval_notes: Optional[str] = None
    issue_date: Optional[date] = None
    expiry_date: Optional[date] = None


class CardStatusUpdate(BaseModel):
    status: str = Field(pattern=CARD_STATUS_PATTERN)
    approval_notes: Optional[str] = None


class PermitCardOut(BaseModel):
    id: str
    card_number: str
    card_type: str
    template_id: Optional[str] = None
    template: Optional[CardTemplateOut] = None
    holder_user_id: Optional[str] = None
    requested_by_id: str
    requested_by_name: str
    approved_by_name: Optional[str] = None
    site_id: Optional[str] = None
    site_name: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    holder_name: str
    employee_code: str
    company_name: str
    position_title: str
    blood_type: Optional[str] = None
    emergency_contact: Optional[str] = None
    photo_path: Optional[str] = None
    supporting_doc_path: Optional[str] = None
    sim_polisi_number: Optional[str] = None
    sim_polisi_class: Optional[str] = None
    sio_certificate_number: Optional[str] = None
    authorized_units: List[str] = []
    access_zones: List[str] = []
    restrictions: Optional[str] = None
    medical_check_date: Optional[date] = None
    theory_score: Optional[int] = None
    practical_score: Optional[int] = None
    request_date: date
    request_time: str
    issue_date: date
    expiry_date: date
    validity_state: str  # ACTIVE, EXPIRING_SOON, EXPIRED, INACTIVE
    days_remaining: int
    status: str
    approved_at: Optional[datetime] = None
    approval_notes: Optional[str] = None
    created_at: datetime
