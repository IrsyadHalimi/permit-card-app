from typing import List, Optional

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1)


class RefreshRequest(BaseModel):
    refresh_token: str


class RoleBrief(BaseModel):
    id: str
    code: str
    name: str


class PermissionOut(BaseModel):
    id: str
    code: str
    description: Optional[str] = None

    model_config = {"from_attributes": True}


class RoleOut(BaseModel):
    id: str
    code: str
    name: str
    description: Optional[str] = None
    is_system: bool
    permissions: List[PermissionOut] = []


class RoleCreate(BaseModel):
    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=100)
    description: Optional[str] = None
    permission_ids: List[str] = []


class RolePermissionsUpdate(BaseModel):
    permission_ids: List[str] = []


class UserOut(BaseModel):
    id: str
    employee_code: str
    full_name: str
    email: str
    phone: Optional[str] = None
    position_title: Optional[str] = None
    company_name: Optional[str] = None
    site_id: Optional[str] = None
    site_name: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    is_active: bool
    roles: List[RoleBrief] = []
    permissions: List[str] = []


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreate(BaseModel):
    employee_code: str = Field(min_length=2, max_length=40)
    full_name: str = Field(min_length=2, max_length=140)
    email: str = Field(min_length=3, max_length=160)
    phone: Optional[str] = None
    position_title: Optional[str] = None
    company_name: Optional[str] = None
    password: str = Field(min_length=6, max_length=100)
    site_id: Optional[str] = None
    department_id: Optional[str] = None
    role_ids: List[str] = []


class UserUpdate(BaseModel):
    employee_code: Optional[str] = Field(default=None, min_length=2, max_length=40)
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=140)
    email: Optional[str] = Field(default=None, min_length=3, max_length=160)
    phone: Optional[str] = None
    position_title: Optional[str] = None
    company_name: Optional[str] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=100)
    site_id: Optional[str] = None
    department_id: Optional[str] = None
    is_active: Optional[bool] = None


class UserRolesUpdate(BaseModel):
    role_ids: List[str]
    scope_site_id: Optional[str] = None
