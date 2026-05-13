import uuid
from datetime import datetime
from pydantic import BaseModel, Field

ALL_TABS = ["Dashboard", "Sell", "Sales History", "Returns", "Products", "Inventory", "Defects", "Users"]
ROLE_DEFAULTS: dict[str, list[str]] = {
    "admin": ALL_TABS,
    "staff": ["Sell", "Returns", "Products"],
}


class UserCreate(BaseModel):
    name: str
    email: str
    password: str = Field(min_length=6)
    role: str = Field(default="staff", pattern="^(admin|staff)$")
    permissions: list[str] | None = None
    branch_id: uuid.UUID | None = None


class UserUpdate(BaseModel):
    name: str | None = None
    role: str | None = Field(default=None, pattern="^(admin|staff)$")
    password: str | None = Field(default=None, min_length=6)
    permissions: list[str] | None = None
    branch_id: uuid.UUID | None = None


class UserOut(BaseModel):
    id: uuid.UUID
    name: str | None
    email: str | None
    role: str
    permissions: list[str] | None
    branch_id: uuid.UUID | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
