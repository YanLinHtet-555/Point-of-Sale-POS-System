"""add category and unit to products

Revision ID: 0006
Revises: 0005
Create Date: 2026-05-04

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("products", sa.Column("category", sa.String, nullable=True))
    op.add_column("products", sa.Column("unit",     sa.String, nullable=True))


def downgrade() -> None:
    op.drop_column("products", "unit")
    op.drop_column("products", "category")
