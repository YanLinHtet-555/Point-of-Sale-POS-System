import uuid
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import cast, Date
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import get_current_user
from app.models.product import Product
from app.models.order import Order, OrderItem, make_receipt_code
from app.models.user import User
from app.schemas.order import CheckoutRequest, OrderOut

router = APIRouter(prefix="/sales", tags=["sales"])


@router.get("/")
def list_orders(
    period: str = "all",
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    tenant_id = user.tenant_id
    query = db.query(Order).filter(Order.tenant_id == tenant_id, Order.status == "completed")
    # Staff can only see their own branch's orders; admin can filter by branch
    if user.branch_id is not None:
        query = query.filter(Order.branch_id == user.branch_id)
    elif branch_id is not None:
        query = query.filter(Order.branch_id == branch_id)

    today = date.today()
    if period == "week":
        week_start = today - timedelta(days=today.weekday())
        query = query.filter(cast(Order.created_at, Date) >= week_start)
    elif period == "month":
        month_start = today.replace(day=1)
        query = query.filter(cast(Order.created_at, Date) >= month_start)
    elif period == "year":
        year_start = today.replace(month=1, day=1)
        query = query.filter(cast(Order.created_at, Date) >= year_start)

    orders = (
        query
        .order_by(Order.created_at.desc())
        .limit(2000)
        .all()
    )

    product_ids = {item.product_id for o in orders for item in o.items}
    products = {p.id: p.name for p in db.query(Product).filter(Product.id.in_(product_ids)).all()}

    result = []
    for order in orders:
        result.append({
            "id": str(order.id),
            "receipt_code": order.receipt_code or make_receipt_code(order.id),
            "total_amount": float(order.total_amount),
            "discount": float(order.discount),
            "created_at": order.created_at.isoformat(),
            "items": [
                {
                    "product_name": products.get(item.product_id, "Unknown"),
                    "qty": item.qty,
                    "price": float(item.price),
                }
                for item in order.items
            ],
        })
    return result


@router.post("/checkout", response_model=OrderOut, status_code=201)
def checkout(body: CheckoutRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    tenant_id = user.tenant_id
    total = 0
    resolved = []

    for item in body.items:
        product = db.query(Product).filter(
            Product.id == item.product_id,
            Product.tenant_id == tenant_id,
        ).first()
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found")
        if product.stock_qty < item.qty:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for '{product.name}'")
        total += float(product.price) * item.qty
        resolved.append((product, item.qty))

    discount = float(body.discount)
    if discount > total:
        raise HTTPException(status_code=400, detail="Discount cannot exceed the order total")
    final_total = round(total - discount, 2)

    import uuid as _uuid
    order_id = _uuid.uuid4()
    order = Order(
        id=order_id,
        tenant_id=tenant_id,
        total_amount=final_total,
        discount=discount,
        status="completed",
        receipt_code=make_receipt_code(order_id),
        branch_id=user.branch_id,
    )
    db.add(order)
    db.flush()

    for product, qty in resolved:
        db.add(OrderItem(order_id=order.id, product_id=product.id, qty=qty, price=product.price))

    db.commit()
    db.refresh(order)
    return order


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    import uuid as _uuid
    order = db.query(Order).filter(Order.id == _uuid.UUID(str(order_id)), Order.tenant_id == user.tenant_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order
