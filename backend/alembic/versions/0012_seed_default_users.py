"""seed default tenant and admin/staff users

Revision ID: 0012
Revises: 0011
Create Date: 2026-05-06
"""
import uuid
import bcrypt
import sqlalchemy as sa
from alembic import op

revision = '0012'
down_revision = '0011'
branch_labels = None
depends_on = None

DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001"

USERS = [
    {"email": "admin@pos.local", "name": "Admin", "password": "admin123", "role": "admin"},
    {"email": "staff@pos.local", "name": "Staff", "password": "staff123", "role": "staff"},
]


def upgrade():
    op.execute(
        sa.text(
            "INSERT INTO tenants (id, name) VALUES (:id, 'Default Shop')"
            " ON CONFLICT (id) DO NOTHING"
        ).bindparams(id=DEFAULT_TENANT_ID)
    )

    for u in USERS:
        pw_hash = bcrypt.hashpw(u["password"].encode(), bcrypt.gensalt()).decode()
        op.execute(
            sa.text("""
                INSERT INTO users (id, tenant_id, name, email, password_hash, role)
                VALUES (:id, :tenant_id, :name, :email, :password_hash, :role)
                ON CONFLICT (email) DO NOTHING
            """).bindparams(
                id=str(uuid.uuid4()),
                tenant_id=DEFAULT_TENANT_ID,
                name=u["name"],
                email=u["email"],
                password_hash=pw_hash,
                role=u["role"],
            )
        )


def downgrade():
    for u in USERS:
        op.execute(
            sa.text("DELETE FROM users WHERE email = :email").bindparams(email=u["email"])
        )
