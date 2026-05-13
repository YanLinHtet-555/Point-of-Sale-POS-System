"""
Shared pytest fixtures.

Uses an in-memory SQLite database so tests run without a live PostgreSQL
instance.  A `now()` SQL function is registered so that SQLAlchemy's
server_default=func.now() columns work correctly on SQLite.

Auth dependencies (get_current_user / require_admin) are overridden to
return a fake admin user so all existing tests continue to pass without
needing real JWT tokens.

A separate `staff_client` fixture overrides only get_current_user with a
staff user, leaving require_admin to run its real 403 logic.

A `branch_staff_client` fixture provides a staff user whose branch_id is
set to the `branch` fixture's id — used for branch-isolation tests.

A `raw_client` fixture applies no auth overrides — used for auth endpoint tests.
"""
import uuid
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event as sa_event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401 — registers all models with Base
from app.database import Base, get_db
from app.core.deps import DEFAULT_TENANT_ID, get_current_user, require_admin
from app.main import app
from app.models.tenant import Tenant
from app.models.user import User

BRANCH_A_ID = uuid.UUID("00000000-0000-0000-0000-000000000099")

_engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)


@sa_event.listens_for(_engine, "connect")
def _register_sqlite_now(dbapi_conn, _record):
    """Register now() so server_default=func.now() works in SQLite."""
    dbapi_conn.create_function("now", 0, lambda: datetime.now().isoformat())


Base.metadata.create_all(bind=_engine)
_Session = sessionmaker(autocommit=False, autoflush=False, bind=_engine)

# Fake admin — bypasses JWT auth in all standard tests
_fake_admin = User(
    id=uuid.UUID("00000000-0000-0000-0000-000000000002"),
    tenant_id=DEFAULT_TENANT_ID,
    role="admin",
    name="Test Admin",
    email="admin@test.local",
)

# Fake staff — used in staff_client fixture
_fake_staff = User(
    id=uuid.UUID("00000000-0000-0000-0000-000000000003"),
    tenant_id=DEFAULT_TENANT_ID,
    role="staff",
    name="Test Staff",
    email="staff@test.local",
)


@pytest.fixture()
def db():
    """Fresh DB state for every test: clear all rows, then seed default tenant."""
    session = _Session()
    for table in reversed(Base.metadata.sorted_tables):
        session.execute(table.delete())
    session.commit()
    session.add(Tenant(id=DEFAULT_TENANT_ID, name="Test Tenant", created_at=datetime.now()))
    session.commit()
    yield session
    session.close()


@pytest.fixture()
def client(db):
    """TestClient wired to the test DB with full admin auth bypassed."""
    def _override():
        yield db

    app.dependency_overrides[get_db] = _override
    app.dependency_overrides[get_current_user] = lambda: _fake_admin
    app.dependency_overrides[require_admin] = lambda: _fake_admin
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def staff_client(db):
    """TestClient with staff user. require_admin explicitly raises 403."""
    from fastapi import HTTPException as _HTTPException

    def _override():
        yield db

    def _deny():
        raise _HTTPException(status_code=403, detail="Admin access required")

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override
    app.dependency_overrides[get_current_user] = lambda: _fake_staff
    app.dependency_overrides[require_admin] = _deny
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def branch(db):
    """Seed a branch row; returns the Branch ORM object."""
    from app.models.branch import Branch
    b = Branch(id=BRANCH_A_ID, tenant_id=DEFAULT_TENANT_ID, name="Branch A")
    db.add(b)
    db.commit()
    return b


@pytest.fixture()
def branch_staff_client(db, branch):
    """TestClient for a staff user whose branch_id is set to the branch fixture."""
    from fastapi import HTTPException as _HTTPException

    staff = User(
        id=uuid.UUID("00000000-0000-0000-0000-000000000004"),
        tenant_id=DEFAULT_TENANT_ID,
        role="staff",
        name="Branch Staff",
        email="branchstaff@test.local",
        branch_id=branch.id,
    )

    def _override():
        yield db

    def _deny():
        raise _HTTPException(status_code=403, detail="Admin access required")

    app.dependency_overrides.clear()
    app.dependency_overrides[get_db] = _override
    app.dependency_overrides[get_current_user] = lambda: staff
    app.dependency_overrides[require_admin] = _deny
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture()
def raw_client(db):
    """TestClient with no auth overrides — for testing login/token endpoints."""
    def _override():
        yield db

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
