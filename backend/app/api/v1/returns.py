import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import get_current_user
from app.models.product import Product
from app.models.order import Order, OrderItem, make_receipt_code
from app.models.return_order import Return, ReturnItem
from app.models.inventory_log import InventoryLog
from app.models.defect import Defect
from app.models.user import User

router = APIRouter(prefix="/returns", tags=["returns"])


@router.get("/")
def list_returns(
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    tenant_id = user.tenant_id
    query = db.query(Return).filter(Return.tenant_id == tenant_id)
    # Staff auto-filtered to their branch; admin can filter by branch
    if user.branch_id is not None:
        query = query.join(Order, Return.order_id == Order.id).filter(Order.branch_id == user.branch_id)
    elif branch_id is not None:
        query = query.join(Order, Return.order_id == Order.id).filter(Order.branch_id == branch_id)

    returns = (
        query
        .order_by(Return.created_at.desc())
        .limit(500)
        .all()
    )

    product_ids = {ri.product_id for r in returns for ri in r.items}
    products = {p.id: p.name for p in db.query(Product).filter(Product.id.in_(product_ids)).all()}

    order_ids = {r.order_id for r in returns}
    orders_map = {
        o.id: o.receipt_code
        for o in db.query(Order).filter(Order.id.in_(order_ids)).all()
    }

    result = []
    for ret in returns:
        result.append({
            "id": str(ret.id),
            "order_id": str(ret.order_id),
            "order_receipt_code": orders_map.get(ret.order_id, ""),
            "total_refund": float(ret.total_refund),
            "note": ret.note,
            "created_at": ret.created_at.isoformat(),
            "items": [
                {
                    "product_name": products.get(ri.product_id, "Unknown"),
                    "qty": ri.qty,
                    "price": float(ri.price),
                    "disposition": ri.disposition,
                }
                for ri in ret.items
            ],
        })
    return result


@router.get("/lookup/{receipt_code}")
def lookup_order(
    receipt_code: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    tenant_id = user.tenant_id
    query = db.query(Order).filter(
        Order.receipt_code == receipt_code,
        Order.tenant_id == tenant_id,
        Order.status == "completed",
    )
    # Staff can only look up orders from their own branch
    if user.branch_id is not None:
        query = query.filter(Order.branch_id == user.branch_id)
    order = query.first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    product_ids = [oi.product_id for oi in order.items]
    products = {p.id: p.name for p in db.query(Product).filter(Product.id.in_(product_ids)).all()}

    returned_map: dict[uuid.UUID, int] = {}
    for oi in order.items:
        already = db.query(func.coalesce(func.sum(ReturnItem.qty), 0)).filter(
            ReturnItem.order_item_id == oi.id
        ).scalar()
        returned_map[oi.id] = int(already)

    return {
        "id": str(order.id),
        "created_at": order.created_at.isoformat(),
        "total_amount": float(order.total_amount),
        "items": [
            {
                "order_item_id": str(oi.id),
                "product_id": str(oi.product_id),
                "product_name": products.get(oi.product_id, "Unknown"),
                "qty": oi.qty,
                "returned_qty": returned_map.get(oi.id, 0),
                "returnable_qty": oi.qty - returned_map.get(oi.id, 0),
                "price": float(oi.price),
            }
            for oi in order.items
        ],
    }


class ReturnLineRequest(BaseModel):
    order_item_id: uuid.UUID
    inventory_qty: int = Field(0, ge=0)
    defect_qty: int = Field(0, ge=0)

    @property
    def total_qty(self) -> int:
        return self.inventory_qty + self.defect_qty


class ReturnRequest(BaseModel):
    order_id: uuid.UUID
    items: list[ReturnLineRequest]
    note: str | None = None


@router.post("/", status_code=201)
def process_return(
    body: ReturnRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    tenant_id = user.tenant_id
    query = db.query(Order).filter(
        Order.id == body.order_id,
        Order.tenant_id == tenant_id,
        Order.status == "completed",
    )
    if user.branch_id is not None:
        query = query.filter(Order.branch_id == user.branch_id)
    order = query.first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order_items_map = {oi.id: oi for oi in order.items}
    total_refund = 0.0
    validated: list[tuple[OrderItem, ReturnLineRequest]] = []

    for req in body.items:
        if req.total_qty == 0:
            continue

        oi = order_items_map.get(req.order_item_id)
        if not oi:
            raise HTTPException(status_code=400, detail=f"Item {req.order_item_id} not in this order")

        already = int(db.query(func.coalesce(func.sum(ReturnItem.qty), 0)).filter(
            ReturnItem.order_item_id == oi.id
        ).scalar())

        if already + req.total_qty > oi.qty:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot return {req.total_qty} of '{oi.product_id}' — only {oi.qty - already} returnable",
            )

        total_refund += float(oi.price) * req.total_qty
        validated.append((oi, req))

    if not validated:
        raise HTTPException(status_code=400, detail="No items selected for return")

    ret = Return(
        tenant_id=tenant_id,
        order_id=order.id,
        total_refund=total_refund,
        note=body.note,
    )
    db.add(ret)
    db.flush()

    for oi, req in validated:
        ref = f"Return #{str(ret.id)[:8].upper()}"

        if req.inventory_qty > 0:
            db.add(ReturnItem(
                return_id=ret.id, order_item_id=oi.id, product_id=oi.product_id,
                qty=req.inventory_qty, price=oi.price, disposition="inventory",
            ))
            db.query(Product).filter(Product.id == oi.product_id).update(
                {"stock_qty": Product.stock_qty + req.inventory_qty}
            )
            db.add(InventoryLog(
                product_id=oi.product_id, order_id=order.id,
                change_qty=req.inventory_qty, type="return", note=ref,
            ))

        if req.defect_qty > 0:
            db.add(ReturnItem(
                return_id=ret.id, order_item_id=oi.id, product_id=oi.product_id,
                qty=req.defect_qty, price=oi.price, disposition="defect",
            ))
            db.add(Defect(
                tenant_id=tenant_id, product_id=oi.product_id,
                return_id=ret.id, qty=req.defect_qty, reason=body.note,
            ))

    db.commit()
    db.refresh(ret)
    return {
        "id": str(ret.id),
        "total_refund": total_refund,
        "items_count": len(validated),
    }
