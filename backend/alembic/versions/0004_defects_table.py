"""defects table and return_items disposition

Revision ID: 0004
Revises: 0003
Create Date: 2026-05-03

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Track disposition per returned item
    op.add_column(
        "return_items",
        sa.Column("disposition", sa.String(20), nullable=False, server_default="inventory"),
    )

    op.create_table(
        "defects",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id", UUID(as_uuid=True), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("return_id", UUID(as_uuid=True), sa.ForeignKey("returns.id"), nullable=True),
        sa.Column("qty", sa.Integer, nullable=False),
        sa.Column("reason", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_index("idx_defects_tenant", "defects", ["tenant_id"])
    op.create_index("idx_defects_product", "defects", ["product_id"])


def downgrade() -> None:
    op.drop_index("idx_defects_product")
    op.drop_index("idx_defects_tenant")
    op.drop_table("defects")
    op.drop_column("return_items", "disposition")
