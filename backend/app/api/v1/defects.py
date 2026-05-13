import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import require_admin
from app.models.product import Product
from app.models.defect import Defect
from app.models.return_order import Return
from app.models.order import Order
from app.models.user import User

router = APIRouter(prefix="/defects", tags=["defects"])


@router.get("/")
def list_defects(
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    query = db.query(Defect).filter(Defect.tenant_id == user.tenant_id)
    if branch_id is not None:
        query = (
            query
            .join(Return, Defect.return_id == Return.id)
            .join(Order, Return.order_id == Order.id)
            .filter(Order.branch_id == branch_id)
        )
    defects = query.order_by(Defect.created_at.desc()).limit(500).all()

    product_ids = {d.product_id for d in defects}
    products = {
        p.id: {"name": p.name, "price": float(p.price)}
        for p in db.query(Product).filter(Product.id.in_(product_ids)).all()
    }

    return [
        {
            "id": str(d.id),
            "product_id": str(d.product_id),
            "product_name": products.get(d.product_id, {}).get("name", "Unknown"),
            "product_price": products.get(d.product_id, {}).get("price", 0),
            "return_id": str(d.return_id) if d.return_id else None,
            "qty": d.qty,
            "reason": d.reason,
            "created_at": d.created_at.isoformat(),
        }
        for d in defects
    ]
