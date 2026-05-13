"""branches table + branch_id on users and orders

Revision ID: 0010
Revises: 0009
Create Date: 2026-05-04
"""
from alembic import op
import sqlalchemy as sa

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "branches",
        sa.Column("id",         sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("tenant_id",  sa.Uuid(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name",       sa.String(),            nullable=False),
        sa.Column("address",    sa.String(),            nullable=True),
        sa.Column("created_at", sa.DateTime(),          server_default=sa.text("now()")),
        sa.UniqueConstraint("tenant_id", "name", name="uq_branches_tenant_name"),
    )
    op.add_column("users",  sa.Column("branch_id", sa.Uuid(as_uuid=True), sa.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True))
    op.add_column("orders", sa.Column("branch_id", sa.Uuid(as_uuid=True), sa.ForeignKey("branches.id", ondelete="SET NULL"), nullable=True))


def downgrade():
    op.drop_column("orders", "branch_id")
    op.drop_column("users",  "branch_id")
    op.drop_table("branches")
