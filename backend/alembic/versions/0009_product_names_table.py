"""product names catalog table

Revision ID: 0009
Revises: 0008
Create Date: 2026-05-04
"""
from alembic import op
import sqlalchemy as sa

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "product_names",
        sa.Column("id",         sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("tenant_id",  sa.Uuid(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name",       sa.String(),            nullable=False),
        sa.Column("created_at", sa.DateTime(),          server_default=sa.text("now()")),
        sa.UniqueConstraint("tenant_id", "name", name="uq_product_names_tenant_name"),
    )


def downgrade():
    op.drop_table("product_names")
