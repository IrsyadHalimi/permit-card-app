from typing import Set

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import RolePermission, User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def get_user_permissions(db: Session, user: User) -> Set[str]:
    role_ids = [ur.role_id for ur in user.user_roles]
    if not role_ids:
        return set()
    rows = (
        db.query(RolePermission)
        .options(joinedload(RolePermission.permission))
        .filter(RolePermission.role_id.in_(role_ids))
        .all()
    )
    return {rp.permission.code for rp in rows if rp.permission}


def serialize_user(db: Session, user: User) -> dict:
    perms = sorted(get_user_permissions(db, user))
    roles = [
        {"id": ur.role.id, "code": ur.role.code, "name": ur.role.name}
        for ur in user.user_roles
        if ur.role
    ]
    return {
        "id": user.id,
        "employee_code": user.employee_code,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "position_title": user.position_title,
        "company_name": user.company_name,
        "site_id": user.site_id,
        "site_name": user.site.name if user.site else None,
        "department_id": user.department_id,
        "department_name": user.department.name if user.department else None,
        "is_active": user.is_active,
        "roles": roles,
        "permissions": perms,
    }


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
    try:
        payload = decode_access_token(credentials.credentials)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired access token.")

    user_id = payload.get("sub")
    user = (
        db.query(User)
        .options(
            joinedload(User.site),
            joinedload(User.department),
            joinedload(User.user_roles).joinedload(UserRole.role),
        )
        .filter(User.id == user_id)
        .first()
    )
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is inactive or not found.")
    return user


def require_permission(*required_codes: str):
    def _checker(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        perms = get_user_permissions(db, current_user)
        if "*" in perms or any(code in perms for code in required_codes):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"You do not have permission to perform this action (requires: {', '.join(required_codes)}).",
        )

    return _checker
