from datetime import date, datetime
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class CardTemplate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "card_templates"

    code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    card_type: Mapped[str] = mapped_column(
        String(30), nullable=False, index=True
    )  # MINE_PERMIT, SIMPER, KIMPER, CONTRACTOR_PERMIT
    orientation: Mapped[str] = mapped_column(String(20), default="PORTRAIT", nullable=False)  # PORTRAIT, LANDSCAPE
    primary_color: Mapped[str] = mapped_column(String(20), default="#1E3A8A", nullable=False)
    accent_color: Mapped[str] = mapped_column(String(20), default="#0284C7", nullable=False)
    badge_label: Mapped[str] = mapped_column(String(60), default="MINE PERMIT", nullable=False)
    company_title: Mapped[str] = mapped_column(String(160), default="PT MINING OPERATIONS INDONESIA", nullable=False)
    company_subtitle: Mapped[str] = mapped_column(String(160), default="Health, Safety & Environment (HSE)", nullable=False)
    authority_title: Mapped[str] = mapped_column(String(140), default="Kepala Teknik Tambang (KTT) / HSE Manager", nullable=False)
    back_terms: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)


class PermitUnit(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "permit_units"

    code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    unit_category: Mapped[str] = mapped_column(
        String(30), nullable=False, index=True
    )  # SIMPER_VEHICLE, KIMPER_EQUIPMENT, ACCESS_ZONE
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)


class PermitCard(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "permit_cards"

    card_number: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    card_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    template_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("card_templates.id", ondelete="SET NULL"), nullable=True
    )
    holder_user_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    requested_by_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    approved_by_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    site_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("sites.id", ondelete="SET NULL"), nullable=True, index=True
    )
    department_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )

    holder_name: Mapped[str] = mapped_column(String(160), nullable=False)
    employee_code: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    company_name: Mapped[str] = mapped_column(String(160), default="PT Mining Operations Indonesia", nullable=False)
    position_title: Mapped[str] = mapped_column(String(140), nullable=False)
    blood_type: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    emergency_contact: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    photo_path: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    supporting_doc_path: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)

    sim_polisi_number: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    sim_polisi_class: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    sio_certificate_number: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    authorized_units: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    access_zones: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    restrictions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    medical_check_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    theory_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    practical_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    request_date: Mapped[date] = mapped_column(Date, nullable=False)
    request_time: Mapped[str] = mapped_column(String(5), default="08:00", nullable=False)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)

    status: Mapped[str] = mapped_column(
        String(30), default="PENDING_APPROVAL", nullable=False, index=True
    )  # PENDING_APPROVAL, ISSUED, SUSPENDED, REVOKED, REJECTED
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    approval_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    template = relationship("CardTemplate", foreign_keys=[template_id])
    holder_user = relationship("User", foreign_keys=[holder_user_id])
    requested_by = relationship("User", foreign_keys=[requested_by_id])
    approved_by = relationship("User", foreign_keys=[approved_by_id])
    site = relationship("Site", foreign_keys=[site_id])
    department = relationship("Department", foreign_keys=[department_id])
