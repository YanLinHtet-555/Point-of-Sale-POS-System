"""add cost_price to products

Revision ID: 0005
Revises: 0004
Create Date: 2026-05-04

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("cost_price", sa.Numeric(10, 2), nullable=True, server_default="0.00"),
    )


def downgrade() -> None:
    op.drop_column("products", "cost_price")
