from typing import Optional

from pydantic import BaseModel, Field


class SiteCreate(BaseModel):
    code: str = Field(min_length=2, max_length=30)
    name: str = Field(min_length=2, max_length=120)
    region: Optional[str] = None


class SiteOut(BaseModel):
    id: str
    code: str
    name: str
    region: Optional[str] = None

    model_config = {"from_attributes": True}


class DepartmentCreate(BaseModel):
    code: str = Field(min_length=2, max_length=30)
    name: str = Field(min_length=2, max_length=120)


class DepartmentOut(BaseModel):
    id: str
    code: str
    name: str

    model_config = {"from_attributes": True}
