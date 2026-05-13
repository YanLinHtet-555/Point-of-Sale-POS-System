import uuid
from decimal import Decimal
from pydantic import BaseModel, Field


class ProductCreate(BaseModel):
    name: str
    category: str | None = None
    unit: str | None = None
    cost_price: Decimal = Field(default=Decimal("0"), ge=0)
    price: Decimal = Field(default=Decimal("0"), ge=0)
    stock_qty: int = Field(default=0, ge=0)
    reorder_level: int = Field(default=5, ge=0)
    barcode: str | None = None
    branch_id: uuid.UUID | None = None


class ProductUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    unit: str | None = None
    cost_price: Decimal | None = Field(default=None, ge=0)
    price: Decimal | None = Field(default=None, ge=0)
    stock_qty: int | None = Field(default=None, ge=0)
    reorder_level: int | None = Field(default=None, ge=0)
    barcode: str | None = None
    branch_id: uuid.UUID | None = None


class ProductOut(BaseModel):
    id: uuid.UUID
    name: str
    category: str | None
    unit: str | None
    price: Decimal
    stock_qty: int
    reorder_level: int
    barcode: str | None
    is_hidden: bool = False
    branch_id: uuid.UUID | None = None

    model_config = {"from_attributes": True}


class ProductOutAdmin(ProductOut):
    cost_price: Decimal | None = None
