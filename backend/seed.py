"""Run once to insert the default Phase-1 tenant."""
import uuid
from app.database import SessionLocal
from app.models.tenant import Tenant
from app.core.deps import DEFAULT_TENANT_ID


def seed():
    db = SessionLocal()
    try:
        exists = db.get(Tenant, DEFAULT_TENANT_ID)
        if not exists:
            db.add(Tenant(id=DEFAULT_TENANT_ID, name="Default Shop"))
            db.commit()
            print("Default tenant created.")
        else:
            print("Default tenant already exists.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
