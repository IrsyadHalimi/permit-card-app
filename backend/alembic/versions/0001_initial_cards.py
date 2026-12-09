"""Initial MinePass Permit, SIMPER & KIMPER Card schema

Revision ID: 0001_initial_cards
Revises:
Create Date: 2026-12-09
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial_cards"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "sites",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(30), nullable=False, unique=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("region", sa.String(120), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_sites_code", "sites", ["code"])

    op.create_table(
        "departments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(30), nullable=False, unique=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_departments_code", "departments", ["code"])

    op.create_table(
        "permissions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(80), nullable=False, unique=True),
        sa.Column("description", sa.Text(), nullable=True),
    )
    op.create_index("ix_permissions_code", "permissions", ["code"])

    op.create_table(
        "roles",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(50), nullable=False, unique=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_system", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_roles_code", "roles", ["code"])

    op.create_table(
        "role_permissions",
        sa.Column("role_id", sa.String(36), sa.ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("permission_id", sa.String(36), sa.ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True),
        sa.UniqueConstraint("role_id", "permission_id", name="uq_role_permission"),
    )

    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("employee_code", sa.String(40), nullable=False, unique=True),
        sa.Column("full_name", sa.String(140), nullable=False),
        sa.Column("email", sa.String(160), nullable=False, unique=True),
        sa.Column("phone", sa.String(40), nullable=True),
        sa.Column("position_title", sa.String(120), nullable=True),
        sa.Column("company_name", sa.String(140), nullable=True),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("site_id", sa.String(36), sa.ForeignKey("sites.id", ondelete="SET NULL"), nullable=True),
        sa.Column("department_id", sa.String(36), sa.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_employee_code", "users", ["employee_code"])
    op.create_index("ix_users_email", "users", ["email"])

    op.create_table(
        "user_roles",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role_id", sa.String(36), sa.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scope_site_id", sa.String(36), sa.ForeignKey("sites.id", ondelete="SET NULL"), nullable=True),
        sa.UniqueConstraint("user_id", "role_id", name="uq_user_role"),
    )
    op.create_index("ix_user_roles_user_id", "user_roles", ["user_id"])
    op.create_index("ix_user_roles_role_id", "user_roles", ["role_id"])

    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_index("ix_refresh_tokens_token_hash", "refresh_tokens", ["token_hash"])

    op.create_table(
        "card_templates",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(40), nullable=False, unique=True),
        sa.Column("name", sa.String(140), nullable=False),
        sa.Column("card_type", sa.String(30), nullable=False),
        sa.Column("orientation", sa.String(20), nullable=False, server_default="PORTRAIT"),
        sa.Column("primary_color", sa.String(20), nullable=False, server_default="#1E3A8A"),
        sa.Column("accent_color", sa.String(20), nullable=False, server_default="#0284C7"),
        sa.Column("badge_label", sa.String(60), nullable=False, server_default="MINE PERMIT"),
        sa.Column("company_title", sa.String(160), nullable=False),
        sa.Column("company_subtitle", sa.String(160), nullable=False),
        sa.Column("authority_title", sa.String(140), nullable=False),
        sa.Column("back_terms", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_card_templates_code", "card_templates", ["code"])
    op.create_index("ix_card_templates_card_type", "card_templates", ["card_type"])
    op.create_index("ix_card_templates_is_active", "card_templates", ["is_active"])

    op.create_table(
        "permit_units",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(40), nullable=False, unique=True),
        sa.Column("name", sa.String(140), nullable=False),
        sa.Column("unit_category", sa.String(30), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_permit_units_code", "permit_units", ["code"])
    op.create_index("ix_permit_units_category", "permit_units", ["unit_category"])
    op.create_index("ix_permit_units_is_active", "permit_units", ["is_active"])

    op.create_table(
        "permit_cards",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("card_number", sa.String(40), nullable=False, unique=True),
        sa.Column("card_type", sa.String(30), nullable=False),
        sa.Column("template_id", sa.String(36), sa.ForeignKey("card_templates.id", ondelete="SET NULL"), nullable=True),
        sa.Column("holder_user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("requested_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("approved_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("site_id", sa.String(36), sa.ForeignKey("sites.id", ondelete="SET NULL"), nullable=True),
        sa.Column("department_id", sa.String(36), sa.ForeignKey("departments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("holder_name", sa.String(160), nullable=False),
        sa.Column("employee_code", sa.String(40), nullable=False),
        sa.Column("company_name", sa.String(160), nullable=False),
        sa.Column("position_title", sa.String(140), nullable=False),
        sa.Column("blood_type", sa.String(10), nullable=True),
        sa.Column("emergency_contact", sa.String(120), nullable=True),
        sa.Column("photo_path", sa.String(300), nullable=True),
        sa.Column("supporting_doc_path", sa.String(300), nullable=True),
        sa.Column("sim_polisi_number", sa.String(60), nullable=True),
        sa.Column("sim_polisi_class", sa.String(30), nullable=True),
        sa.Column("sio_certificate_number", sa.String(80), nullable=True),
        sa.Column("authorized_units", sa.JSON(), nullable=False),
        sa.Column("access_zones", sa.JSON(), nullable=False),
        sa.Column("restrictions", sa.Text(), nullable=True),
        sa.Column("medical_check_date", sa.Date(), nullable=True),
        sa.Column("theory_score", sa.Integer(), nullable=True),
        sa.Column("practical_score", sa.Integer(), nullable=True),
        sa.Column("request_date", sa.Date(), nullable=False),
        sa.Column("request_time", sa.String(5), nullable=False, server_default="08:00"),
        sa.Column("issue_date", sa.Date(), nullable=False),
        sa.Column("expiry_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="PENDING_APPROVAL"),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("approval_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_permit_cards_card_number", "permit_cards", ["card_number"])
    op.create_index("ix_permit_cards_card_type", "permit_cards", ["card_type"])
    op.create_index("ix_permit_cards_employee_code", "permit_cards", ["employee_code"])
    op.create_index("ix_permit_cards_expiry_date", "permit_cards", ["expiry_date"])
    op.create_index("ix_permit_cards_status", "permit_cards", ["status"])


def downgrade() -> None:
    op.drop_table("permit_cards")
    op.drop_table("permit_units")
    op.drop_table("card_templates")
    op.drop_table("refresh_tokens")
    op.drop_table("user_roles")
    op.drop_table("users")
    op.drop_table("role_permissions")
    op.drop_table("roles")
    op.drop_table("permissions")
    op.drop_table("departments")
    op.drop_table("sites")
