import uuid
from datetime import datetime
from sqlalchemy import Boolean, String, Numeric, Integer, DateTime, Uuid, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("tenant_id", "barcode", name="uq_products_tenant_barcode"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"))
    barcode: Mapped[str | None] = mapped_column(String)
    name: Mapped[str] = mapped_column(String, nullable=False)
    category: Mapped[str | None] = mapped_column(String, nullable=True)
    unit: Mapped[str | None] = mapped_column(String, nullable=True)
    cost_price: Mapped[float | None] = mapped_column(Numeric(10, 2), nullable=True, server_default="0.00")
    price: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False, server_default="0.00")
    stock_qty: Mapped[int] = mapped_column(Integer, server_default="0")
    reorder_level: Mapped[int] = mapped_column(Integer, server_default="5")
    is_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false", default=False)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), ForeignKey("branches.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
