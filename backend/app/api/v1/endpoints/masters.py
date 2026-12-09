from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.db.session import get_db
from app.models import Department, PermitUnit, Site, User
from app.schemas.cards import PermitUnitCreate, PermitUnitOut, PermitUnitUpdate
from app.schemas.common import PaginatedResponse, paginate
from app.schemas.masters import DepartmentCreate, DepartmentOut, SiteCreate, SiteOut

router = APIRouter()


@router.get("/sites", response_model=PaginatedResponse[SiteOut])
def list_sites(
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Site)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Site.code.ilike(like), Site.name.ilike(like)))
    total = q.count()
    items = q.order_by(Site.name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate(items, total, page, page_size)


@router.post("/sites", response_model=SiteOut, status_code=201)
def create_site(
    payload: SiteCreate,
    _: User = Depends(require_permission("master:manage")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(Site).filter(Site.code == code).first():
        raise HTTPException(status_code=409, detail=f"Site code '{code}' already exists.")
    obj = Site(code=code, name=payload.name.strip(), region=payload.region)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/departments", response_model=PaginatedResponse[DepartmentOut])
def list_departments(
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Department)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(Department.code.ilike(like), Department.name.ilike(like)))
    total = q.count()
    items = q.order_by(Department.name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate(items, total, page, page_size)


@router.post("/departments", response_model=DepartmentOut, status_code=201)
def create_department(
    payload: DepartmentCreate,
    _: User = Depends(require_permission("master:manage")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(Department).filter(Department.code == code).first():
        raise HTTPException(status_code=409, detail=f"Department code '{code}' already exists.")
    obj = Department(code=code, name=payload.name.strip())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/units", response_model=PaginatedResponse[PermitUnitOut])
def list_permit_units(
    unit_category: Optional[str] = None,
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(PermitUnit)
    if unit_category:
        q = q.filter(PermitUnit.unit_category == unit_category)
    if is_active is not None:
        q = q.filter(PermitUnit.is_active == is_active)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(or_(PermitUnit.code.ilike(like), PermitUnit.name.ilike(like)))
    total = q.count()
    items = q.order_by(PermitUnit.unit_category.asc(), PermitUnit.name.asc()).offset((page - 1) * page_size).limit(page_size).all()
    return paginate(items, total, page, page_size)


@router.post("/units", response_model=PermitUnitOut, status_code=201)
def create_permit_unit(
    payload: PermitUnitCreate,
    _: User = Depends(require_permission("template:manage", "master:manage")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(PermitUnit).filter(PermitUnit.code == code).first():
        raise HTTPException(status_code=409, detail=f"Unit code '{code}' already exists.")
    obj = PermitUnit(
        code=code,
        name=payload.name.strip(),
        unit_category=payload.unit_category,
        description=payload.description.strip() if payload.description else None,
        is_active=payload.is_active,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/units/{unit_id}", response_model=PermitUnitOut)
def update_permit_unit(
    unit_id: str,
    payload: PermitUnitUpdate,
    _: User = Depends(require_permission("template:manage", "master:manage")),
    db: Session = Depends(get_db),
):
    obj = db.query(PermitUnit).filter(PermitUnit.id == unit_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Permit unit not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(obj, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    db.refresh(obj)
    return obj
