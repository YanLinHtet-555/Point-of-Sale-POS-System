import uuid
from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, cast, Date, extract
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import require_admin
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.return_order import Return
from app.models.defect import Defect
from app.models.user import User

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

MONTH_LABELS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]


@router.get("/")
def get_dashboard(
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    tenant_id = user.tenant_id
    today = date.today()

    base = db.query(Order).filter(Order.tenant_id == tenant_id, Order.status == "completed")
    if branch_id is not None:
        base = base.filter(Order.branch_id == branch_id)

    def order_stats(filter_clause):
        q = db.query(
            func.coalesce(func.sum(Order.total_amount), 0).label("sales"),
            func.count(Order.id).label("orders"),
        ).filter(Order.tenant_id == tenant_id, Order.status == "completed", filter_clause)
        if branch_id is not None:
            q = q.filter(Order.branch_id == branch_id)
        return q.first()

    week_start  = today - timedelta(days=today.weekday())
    year_start  = today.replace(month=1, day=1)

    today_r = order_stats(cast(Order.created_at, Date) == today)
    week_r  = order_stats(cast(Order.created_at, Date) >= week_start)
    month_r = order_stats(cast(Order.created_at, Date) >= today.replace(day=1))
    year_r  = order_stats(cast(Order.created_at, Date) >= year_start)

    # Returns — year-to-date
    yr_ret_q = db.query(
        func.count(Return.id).label("count"),
        func.coalesce(func.sum(Return.total_refund), 0).label("refund"),
    ).filter(
        Return.tenant_id == tenant_id,
        cast(Return.created_at, Date) >= year_start,
    )
    if branch_id is not None:
        yr_ret_q = yr_ret_q.join(Order, Return.order_id == Order.id).filter(Order.branch_id == branch_id)
    yr_ret = yr_ret_q.first()

    # Returns — this month
    mo_ret_q = db.query(
        func.count(Return.id).label("count"),
        func.coalesce(func.sum(Return.total_refund), 0).label("refund"),
    ).filter(
        Return.tenant_id == tenant_id,
        cast(Return.created_at, Date) >= today.replace(day=1),
    )
    if branch_id is not None:
        mo_ret_q = mo_ret_q.join(Order, Return.order_id == Order.id).filter(Order.branch_id == branch_id)
    mo_ret = mo_ret_q.first()

    # Defects — all-time count, qty, estimated loss
    defect_q = db.query(
        func.count(Defect.id).label("count"),
        func.coalesce(func.sum(Defect.qty), 0).label("qty"),
        func.coalesce(func.sum(Defect.qty * Product.price), 0).label("loss"),
    ).join(Product, Defect.product_id == Product.id).filter(
        Defect.tenant_id == tenant_id,
    )
    if branch_id is not None:
        defect_q = (
            defect_q
            .join(Return, Defect.return_id == Return.id)
            .join(Order, Return.order_id == Order.id)
            .filter(Order.branch_id == branch_id)
        )
    defect_rows = defect_q.first()

    # Estimated profit = year sales − year cost of goods sold
    cost_sq = (
        db.query(
            OrderItem.order_id,
            func.sum(OrderItem.qty * func.coalesce(Product.cost_price, 0)).label("cost"),
        )
        .join(Product, Product.id == OrderItem.product_id)
        .group_by(OrderItem.order_id)
        .subquery()
    )
    year_cost_q = db.query(
        func.coalesce(func.sum(cost_sq.c.cost), 0).label("cost"),
    ).join(Order, Order.id == cost_sq.c.order_id).filter(
        Order.tenant_id == tenant_id,
        Order.status == "completed",
        cast(Order.created_at, Date) >= year_start,
    )
    if branch_id is not None:
        year_cost_q = year_cost_q.filter(Order.branch_id == branch_id)
    year_cost_row = year_cost_q.first()
    year_cost = float(year_cost_row.cost)
    est_profit = float(year_r.sales) - year_cost

    low_q = db.query(Product).filter(
        Product.tenant_id == tenant_id,
        Product.stock_qty <= Product.reorder_level,
    )
    if branch_id is not None:
        low_q = low_q.filter(Product.branch_id == branch_id)
    low_stock = low_q.order_by(Product.stock_qty).all()

    return {
        "today_sales":   float(today_r.sales),
        "today_orders":  today_r.orders,
        "week_sales":    float(week_r.sales),
        "week_orders":   week_r.orders,
        "month_sales":   float(month_r.sales),
        "month_orders":  month_r.orders,
        "year_sales":    float(year_r.sales),
        "year_orders":   year_r.orders,
        "total_orders":  base.count(),
        "year_returns_count":  yr_ret.count,
        "year_returns_refund": float(yr_ret.refund),
        "month_returns_count": mo_ret.count,
        "month_returns_refund":float(mo_ret.refund),
        "defects_count": int(defect_rows.count),
        "defects_qty":   int(defect_rows.qty),
        "defects_loss":  float(defect_rows.loss),
        "year_cost":  year_cost,
        "est_profit": est_profit,
        "low_stock": [
            {"id": str(p.id), "name": p.name, "stock_qty": p.stock_qty, "reorder_level": p.reorder_level}
            for p in low_stock
        ],
    }


@router.get("/charts")
def get_charts(
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    tenant_id = user.tenant_id
    today = date.today()

    base_filters = [Order.tenant_id == tenant_id, Order.status == "completed"]
    if branch_id is not None:
        base_filters.append(Order.branch_id == branch_id)

    cost_sq = (
        db.query(
            OrderItem.order_id,
            func.sum(OrderItem.qty * func.coalesce(Product.cost_price, 0)).label("cost"),
        )
        .join(Product, Product.id == OrderItem.product_id)
        .group_by(OrderItem.order_id)
        .subquery()
    )

    # ── Weekly: last 7 days ───────────────────────────────────────
    seven_ago = today - timedelta(days=6)
    weekly_rows = db.query(
        cast(Order.created_at, Date).label("day"),
        func.coalesce(func.sum(Order.total_amount), 0).label("revenue"),
        func.count(Order.id).label("orders"),
        func.coalesce(func.sum(cost_sq.c.cost), 0).label("cost"),
    ).outerjoin(cost_sq, cost_sq.c.order_id == Order.id).filter(
        *base_filters,
        cast(Order.created_at, Date) >= seven_ago,
    ).group_by(cast(Order.created_at, Date)).order_by(cast(Order.created_at, Date)).all()

    weekly_map = {
        str(r.day): {"revenue": float(r.revenue), "orders": r.orders, "cost": float(r.cost)}
        for r in weekly_rows
    }
    weekly = []
    for i in range(7):
        d = seven_ago + timedelta(days=i)
        m = weekly_map.get(str(d), {})
        rev  = m.get("revenue", 0)
        cost = m.get("cost", 0)
        weekly.append({
            "date":    str(d),
            "label":   d.strftime("%a"),
            "revenue": rev,
            "cost":    cost,
            "profit":  round(rev - cost, 2),
            "orders":  m.get("orders", 0),
        })

    # ── Daily: last 30 days ──────────────────────────────────────
    thirty_ago = today - timedelta(days=29)
    daily_rows = db.query(
        cast(Order.created_at, Date).label("day"),
        func.coalesce(func.sum(Order.total_amount), 0).label("revenue"),
        func.count(Order.id).label("orders"),
        func.coalesce(func.sum(cost_sq.c.cost), 0).label("cost"),
    ).outerjoin(cost_sq, cost_sq.c.order_id == Order.id).filter(
        *base_filters,
        cast(Order.created_at, Date) >= thirty_ago,
    ).group_by(cast(Order.created_at, Date)).order_by(cast(Order.created_at, Date)).all()

    daily_map = {
        str(r.day): {"revenue": float(r.revenue), "orders": r.orders, "cost": float(r.cost)}
        for r in daily_rows
    }
    daily = []
    for i in range(30):
        d = thirty_ago + timedelta(days=i)
        m = daily_map.get(str(d), {})
        rev  = m.get("revenue", 0)
        cost = m.get("cost", 0)
        daily.append({
            "date":    str(d),
            "label":   d.strftime("%d %b"),
            "revenue": rev,
            "cost":    cost,
            "profit":  round(rev - cost, 2),
            "orders":  m.get("orders", 0),
        })

    # ── Monthly: current year ─────────────────────────────────────
    year_start = today.replace(month=1, day=1)
    monthly_rows = db.query(
        extract("month", Order.created_at).label("month"),
        func.coalesce(func.sum(Order.total_amount), 0).label("revenue"),
        func.count(Order.id).label("orders"),
        func.coalesce(func.sum(cost_sq.c.cost), 0).label("cost"),
    ).outerjoin(cost_sq, cost_sq.c.order_id == Order.id).filter(
        *base_filters,
        cast(Order.created_at, Date) >= year_start,
    ).group_by(extract("month", Order.created_at)).order_by(extract("month", Order.created_at)).all()

    monthly_map = {
        int(r.month): {"revenue": float(r.revenue), "orders": r.orders, "cost": float(r.cost)}
        for r in monthly_rows
    }
    monthly = []
    for m in range(1, 13):
        mm = monthly_map.get(m, {})
        rev  = mm.get("revenue", 0)
        cost = mm.get("cost", 0)
        monthly.append({
            "month":   m,
            "label":   MONTH_LABELS[m - 1],
            "revenue": rev,
            "cost":    cost,
            "profit":  round(rev - cost, 2),
            "orders":  mm.get("orders", 0),
        })

    # ── Yearly: last 3 years ──────────────────────────────────────
    yearly_rows = db.query(
        extract("year", Order.created_at).label("year"),
        func.coalesce(func.sum(Order.total_amount), 0).label("revenue"),
        func.count(Order.id).label("orders"),
        func.coalesce(func.sum(cost_sq.c.cost), 0).label("cost"),
    ).outerjoin(cost_sq, cost_sq.c.order_id == Order.id).filter(
        *base_filters,
        cast(Order.created_at, Date) >= date(today.year - 2, 1, 1),
    ).group_by(extract("year", Order.created_at)).order_by(extract("year", Order.created_at)).all()

    yearly = []
    for r in yearly_rows:
        rev  = float(r.revenue)
        cost = float(r.cost)
        yearly.append({
            "year":    int(r.year),
            "label":   str(int(r.year)),
            "revenue": rev,
            "cost":    cost,
            "profit":  round(rev - cost, 2),
            "orders":  r.orders,
        })

    return {"weekly": weekly, "daily": daily, "monthly": monthly, "yearly": yearly}
