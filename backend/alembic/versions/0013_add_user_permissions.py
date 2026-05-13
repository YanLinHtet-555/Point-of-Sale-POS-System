"""add permissions column to users

Revision ID: 0013
Revises: 0012
Create Date: 2026-05-06
"""
import sqlalchemy as sa
from alembic import op

revision = '0013'
down_revision = '0012'
branch_labels = None
depends_on = None


def upgrade():
    # IF NOT EXISTS makes this safe to run even if the column already exists
    op.execute(sa.text(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions TEXT"
    ))


def downgrade():
    op.drop_column("users", "permissions")
