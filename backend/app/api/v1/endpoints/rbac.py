from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_permission, serialize_user
from app.core.security import hash_password
from app.db.session import get_db
from app.models import Permission, RefreshToken, Role, RolePermission, User, UserRole
from app.schemas.auth import (
    PermissionOut,
    RoleCreate,
    RoleOut,
    RolePermissionsUpdate,
    UserCreate,
    UserOut,
    UserRolesUpdate,
    UserUpdate,
)
from app.schemas.common import PaginatedResponse, paginate

router = APIRouter()


def _serialize_role(role: Role) -> dict:
    perms = [
        {"id": rp.permission.id, "code": rp.permission.code, "description": rp.permission.description}
        for rp in role.role_permissions
        if rp.permission
    ]
    return {
        "id": role.id,
        "code": role.code,
        "name": role.name,
        "description": role.description,
        "is_system": role.is_system,
        "permissions": perms,
    }


def _load_user(db: Session, user_id: str) -> User | None:
    return (
        db.query(User)
        .options(
            joinedload(User.site),
            joinedload(User.department),
            joinedload(User.user_roles).joinedload(UserRole.role),
        )
        .filter(User.id == user_id)
        .first()
    )


@router.get("/permissions", response_model=List[PermissionOut])
def list_permissions(
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    return db.query(Permission).order_by(Permission.code.asc()).all()


@router.get("/roles", response_model=PaginatedResponse[RoleOut])
def list_roles(
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    q = db.query(Role).options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Role.code.ilike(like), Role.name.ilike(like)))
    total = q.count()
    rows = q.order_by(Role.name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate([_serialize_role(r) for r in rows], total, page, page_size)


@router.post("/roles", response_model=RoleOut, status_code=201)
def create_role(
    payload: RoleCreate,
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(Role).filter(Role.code == code).first():
        raise HTTPException(status_code=409, detail=f"Role code '{code}' already exists.")
    role = Role(code=code, name=payload.name.strip(), description=payload.description)
    db.add(role)
    db.flush()
    for pid in set(payload.permission_ids):
        if db.query(Permission).filter(Permission.id == pid).first():
            db.add(RolePermission(role_id=role.id, permission_id=pid))
    db.commit()
    role = (
        db.query(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .filter(Role.id == role.id)
        .first()
    )
    return _serialize_role(role)


@router.put("/roles/{role_id}/permissions", response_model=RoleOut)
def update_role_permissions(
    role_id: str,
    payload: RolePermissionsUpdate,
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Role not found.")
    db.query(RolePermission).filter(RolePermission.role_id == role.id).delete()
    for pid in set(payload.permission_ids):
        if db.query(Permission).filter(Permission.id == pid).first():
            db.add(RolePermission(role_id=role.id, permission_id=pid))
    db.commit()
    role = (
        db.query(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .filter(Role.id == role.id)
        .first()
    )
    return _serialize_role(role)


@router.get("/users", response_model=PaginatedResponse[UserOut])
def list_users(
    search: Optional[str] = None,
    site_id: Optional[str] = None,
    department_id: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(User).options(
        joinedload(User.site),
        joinedload(User.department),
        joinedload(User.user_roles).joinedload(UserRole.role),
    )
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                User.employee_code.ilike(like),
                User.full_name.ilike(like),
                User.email.ilike(like),
            )
        )
    if site_id:
        q = q.filter(User.site_id == site_id)
    if department_id:
        q = q.filter(User.department_id == department_id)
    total = q.count()
    rows = q.order_by(User.full_name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate([serialize_user(db, u) for u in rows], total, page, page_size)


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(
    payload: UserCreate,
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    emp_code = payload.employee_code.strip().upper()
    if db.query(User).filter(or_(User.email == email, User.employee_code == emp_code)).first():
        raise HTTPException(status_code=409, detail="Email or Employee ID already exists.")
    user = User(
        employee_code=emp_code,
        full_name=payload.full_name.strip(),
        email=email,
        phone=payload.phone,
        position_title=payload.position_title,
        company_name=payload.company_name or "PT Mining Operations Indonesia",
        password_hash=hash_password(payload.password),
        site_id=payload.site_id or None,
        department_id=payload.department_id or None,
        is_active=True,
    )
    db.add(user)
    db.flush()
    for rid in set(payload.role_ids):
        if db.query(Role).filter(Role.id == rid).first():
            db.add(UserRole(user_id=user.id, role_id=rid, scope_site_id=user.site_id))
    db.commit()
    return serialize_user(db, _load_user(db, user.id))


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: str,
    payload: UserUpdate,
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    data = payload.model_dump(exclude_unset=True)

    if "employee_code" in data and data["employee_code"]:
        new_code = data["employee_code"].strip().upper()
        if db.query(User).filter(User.employee_code == new_code, User.id != user.id).first():
            raise HTTPException(status_code=409, detail=f"Employee ID '{new_code}' is already in use.")
        user.employee_code = new_code

    if "email" in data and data["email"]:
        new_email = data["email"].strip().lower()
        if db.query(User).filter(User.email == new_email, User.id != user.id).first():
            raise HTTPException(status_code=409, detail=f"Email '{new_email}' is already in use.")
        user.email = new_email

    if "full_name" in data and data["full_name"]:
        user.full_name = data["full_name"].strip()
    if "phone" in data:
        user.phone = data["phone"] or None
    if "position_title" in data:
        user.position_title = data["position_title"] or None
    if "company_name" in data:
        user.company_name = data["company_name"] or None
    if "site_id" in data:
        user.site_id = data["site_id"] or None
    if "department_id" in data:
        user.department_id = data["department_id"] or None

    revoke_sessions = False
    if "is_active" in data and data["is_active"] is not None:
        user.is_active = data["is_active"]
        if not user.is_active:
            revoke_sessions = True

    if "password" in data and data["password"]:
        user.password_hash = hash_password(data["password"])
        revoke_sessions = True

    if revoke_sessions:
        now = datetime.now(timezone.utc)
        (
            db.query(RefreshToken)
            .filter(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .update({"revoked_at": now})
        )

    db.commit()
    return serialize_user(db, _load_user(db, user.id))


@router.put("/users/{user_id}/roles", response_model=UserOut)
def update_user_roles(
    user_id: str,
    payload: UserRolesUpdate,
    _: User = Depends(require_permission("rbac:manage")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    db.query(UserRole).filter(UserRole.user_id == user.id).delete()
    for rid in set(payload.role_ids):
        if db.query(Role).filter(Role.id == rid).first():
            db.add(UserRole(user_id=user.id, role_id=rid, scope_site_id=payload.scope_site_id or user.site_id))
    db.commit()
    return serialize_user(db, _load_user(db, user.id))
