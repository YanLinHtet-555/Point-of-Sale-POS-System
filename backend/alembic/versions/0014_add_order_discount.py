"""add discount column to orders

Revision ID: 0014
Revises: 0013
Create Date: 2026-05-06
"""
import sqlalchemy as sa
from alembic import op

revision = '0014'
down_revision = '0013'
branch_labels = None
depends_on = None


def upgrade():
    op.execute(sa.text(
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount NUMERIC(10,2) DEFAULT 0.00"
    ))


def downgrade():
    op.drop_column("orders", "discount")
