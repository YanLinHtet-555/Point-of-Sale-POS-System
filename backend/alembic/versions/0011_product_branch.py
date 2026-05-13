"""add branch_id to products

Revision ID: 0011
Revises: 0010
Create Date: 2026-05-04
"""
from alembic import op
import sqlalchemy as sa

revision = '0011'
down_revision = '0010'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('products', sa.Column(
        'branch_id',
        sa.Uuid(as_uuid=True),
        nullable=True,
    ))
    op.create_foreign_key(
        'fk_products_branch_id', 'products', 'branches',
        ['branch_id'], ['id'], ondelete='SET NULL',
    )


def downgrade():
    op.drop_constraint('fk_products_branch_id', 'products', type_='foreignkey')
    op.drop_column('products', 'branch_id')
