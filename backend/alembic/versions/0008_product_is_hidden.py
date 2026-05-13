"""product is_hidden flag

Revision ID: 0008
Revises: 0007
Create Date: 2026-05-04
"""
from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "products",
        sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default="false"),
    )


def downgrade():
    op.drop_column("products", "is_hidden")
