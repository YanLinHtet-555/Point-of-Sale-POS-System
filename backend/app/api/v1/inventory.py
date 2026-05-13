import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import require_admin
from app.models.product import Product
from app.models.inventory_log import InventoryLog
from app.models.user import User

router = APIRouter(prefix="/inventory", tags=["inventory"])


class RestockRequest(BaseModel):
    qty: int = Field(..., gt=0)
    note: str | None = None


@router.post("/{product_id}/restock", status_code=200)
def restock_product(
    product_id: uuid.UUID,
    body: RestockRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    product = db.query(Product).filter(
        Product.id == product_id,
        Product.tenant_id == user.tenant_id,
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    product.stock_qty += body.qty
    db.add(InventoryLog(
        product_id=product.id,
        change_qty=body.qty,
        type="restock",
        note=body.note,
    ))
    db.commit()
    db.refresh(product)

    return {
        "id": str(product.id),
        "name": product.name,
        "stock_qty": product.stock_qty,
        "reorder_level": product.reorder_level,
    }
