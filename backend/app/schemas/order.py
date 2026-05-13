import uuid
from decimal import Decimal
from datetime import datetime
from pydantic import BaseModel, Field


class CartItem(BaseModel):
    product_id: uuid.UUID
    qty: int = Field(gt=0)


class CheckoutRequest(BaseModel):
    items: list[CartItem] = Field(min_length=1)
    discount: Decimal = Field(default=Decimal("0"), ge=0)


class OrderItemOut(BaseModel):
    product_id: uuid.UUID
    qty: int
    price: Decimal

    model_config = {"from_attributes": True}


class OrderOut(BaseModel):
    id: uuid.UUID
    receipt_code: str | None = None
    total_amount: Decimal
    discount: Decimal = Decimal("0")
    status: str
    created_at: datetime
    items: list[OrderItemOut]

    model_config = {"from_attributes": True}
