"""
Run once to create the default admin and staff accounts.

    cd backend
    python seed_users.py

Credentials are read from environment variables (with fallbacks):
  SEED_ADMIN_EMAIL    / SEED_ADMIN_PASSWORD   (role: admin)
  SEED_STAFF_EMAIL    / SEED_STAFF_PASSWORD   (role: staff)
"""
import os
import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.tenant import Tenant
from app.models.user import User
from app.core.security import hash_password
from app.core.deps import DEFAULT_TENANT_ID

USERS = [
    {
        "email":    os.getenv("SEED_ADMIN_EMAIL",    "admin@pos.local"),
        "name":     os.getenv("SEED_ADMIN_NAME",     "Admin"),
        "password": os.getenv("SEED_ADMIN_PASSWORD", "admin123"),
        "role":     "admin",
    },
    {
        "email":    os.getenv("SEED_STAFF_EMAIL",    "staff@pos.local"),
        "name":     os.getenv("SEED_STAFF_NAME",     "Staff"),
        "password": os.getenv("SEED_STAFF_PASSWORD", "staff123"),
        "role":     "staff",
    },
]


def seed(db: Session) -> None:
    tenant = db.query(Tenant).filter(Tenant.id == DEFAULT_TENANT_ID).first()
    if not tenant:
        db.add(Tenant(id=DEFAULT_TENANT_ID, name="Default", created_at=datetime.now()))
        db.commit()
        print("Created default tenant.")

    for u in USERS:
        existing = db.query(User).filter(User.email == u["email"]).first()
        if existing:
            print(f"  skip  {u['email']} (already exists)")
            continue
        db.add(User(
            id=uuid.uuid4(),
            tenant_id=DEFAULT_TENANT_ID,
            name=u["name"],
            email=u["email"],
            password_hash=hash_password(u["password"]),
            role=u["role"],
        ))
        print(f"  added {u['email']} ({u['role']})")

    db.commit()
    print("Done.")


if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()
