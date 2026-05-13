"""returns tables

Revision ID: 0002
Revises: 0001
Create Date: 2026-05-03

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Expand inventory_logs type constraint to include 'return'
    op.drop_constraint("ck_inventory_logs_type", "inventory_logs")
    op.create_check_constraint(
        "ck_inventory_logs_type", "inventory_logs",
        "type IN ('sale', 'restock', 'adjustment', 'return')",
    )

    op.create_table(
        "returns",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_id", UUID(as_uuid=True), sa.ForeignKey("orders.id"), nullable=False),
        sa.Column("total_refund", sa.Numeric(10, 2), server_default="0.00"),
        sa.Column("note", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_table(
        "return_items",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("return_id", UUID(as_uuid=True), sa.ForeignKey("returns.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_item_id", UUID(as_uuid=True), sa.ForeignKey("order_items.id"), nullable=False),
        sa.Column("product_id", UUID(as_uuid=True), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("qty", sa.Integer, nullable=False),
        sa.Column("price", sa.Numeric(10, 2), nullable=False),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_index("idx_returns_order", "returns", ["order_id"])
    op.create_index("idx_return_items_return", "return_items", ["return_id"])
    op.create_index("idx_return_items_order_item", "return_items", ["order_item_id"])


def downgrade() -> None:
    op.drop_index("idx_return_items_order_item")
    op.drop_index("idx_return_items_return")
    op.drop_index("idx_returns_order")
    op.drop_table("return_items")
    op.drop_table("returns")

    op.drop_constraint("ck_inventory_logs_type", "inventory_logs")
    op.create_check_constraint(
        "ck_inventory_logs_type", "inventory_logs",
        "type IN ('sale', 'restock', 'adjustment')",
    )
