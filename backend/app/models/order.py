import uuid
import hashlib
from datetime import datetime
from sqlalchemy import String, Numeric, Integer, DateTime, Uuid, ForeignKey, CheckConstraint, func, event
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def make_receipt_code(order_id: uuid.UUID) -> str:
    h = hashlib.sha256(str(order_id).encode()).digest()
    num = int.from_bytes(h[:6], "big") % (10 ** 12)
    return str(num).zfill(12)


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'completed', 'cancelled')", name="ck_orders_status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"))
    customer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("customers.id"))
    total_amount: Mapped[float] = mapped_column(Numeric(10, 2), server_default="0.00")
    discount: Mapped[float] = mapped_column(Numeric(10, 2), server_default="0.00")
    status: Mapped[str] = mapped_column(String, server_default="pending")
    receipt_code: Mapped[str] = mapped_column(String(12), nullable=True)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    items: Mapped[list["OrderItem"]] = relationship("OrderItem", back_populates="order")
    payments: Mapped[list["Payment"]] = relationship("Payment", back_populates="order")


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("orders.id", ondelete="CASCADE"))
    product_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("products.id"))
    qty: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
    price: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False)  # captured at scan time

    order: Mapped["Order"] = relationship("Order", back_populates="items")
