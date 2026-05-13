"""add receipt_code to orders

Revision ID: 0003
Revises: 0002
Create Date: 2026-05-03

"""
from typing import Sequence, Union
import hashlib
from alembic import op
import sqlalchemy as sa

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _make_receipt_code(order_id_str: str) -> str:
    h = hashlib.sha256(order_id_str.encode()).digest()
    num = int.from_bytes(h[:6], "big") % (10 ** 12)
    return str(num).zfill(12)


def upgrade() -> None:
    op.add_column("orders", sa.Column("receipt_code", sa.String(12), nullable=True))

    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT id FROM orders")).fetchall()
    for row in rows:
        code = _make_receipt_code(str(row[0]))
        conn.execute(
            sa.text("UPDATE orders SET receipt_code = :code WHERE id = :id"),
            {"code": code, "id": str(row[0])},
        )

    op.alter_column("orders", "receipt_code", nullable=False, server_default="")
    op.create_index("idx_orders_receipt_code", "orders", ["tenant_id", "receipt_code"], unique=True)


def downgrade() -> None:
    op.drop_index("idx_orders_receipt_code")
    op.drop_column("orders", "receipt_code")
