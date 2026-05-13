"""
Test cases for /api/v1/auth/login and token-protected endpoints.
"""
import pytest
from app.core.deps import DEFAULT_TENANT_ID
from app.core.security import hash_password
from app.models.user import User


@pytest.fixture()
def auth_user(db):
    """Seed a real user with a hashed password for login tests."""
    user = User(
        tenant_id=DEFAULT_TENANT_ID,
        email="test@pos.local",
        password_hash=hash_password("secret123"),
        name="Test User",
        role="admin",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


# ── Login ─────────────────────────────────────────────────────────────────────

def test_login_valid_credentials(raw_client, auth_user):
    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "test@pos.local",
        "password": "secret123",
    })
    assert resp.status_code == 200
    body = resp.json()
    assert "access_token" in body
    assert body["token_type"] == "bearer"
    assert body["role"] == "admin"
    assert body["name"] == "Test User"


def test_login_wrong_password_returns_401(raw_client, auth_user):
    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "test@pos.local",
        "password": "wrongpassword",
    })
    assert resp.status_code == 401
    assert "Invalid" in resp.json()["detail"]


def test_login_unknown_email_returns_401(raw_client):
    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "nobody@pos.local",
        "password": "secret123",
    })
    assert resp.status_code == 401


def test_login_missing_fields_returns_422(raw_client):
    resp = raw_client.post("/api/v1/auth/login", json={"email": "test@pos.local"})
    assert resp.status_code == 422


# ── Token usage ───────────────────────────────────────────────────────────────

def test_valid_token_grants_access(raw_client, auth_user):
    """Token from login should work on protected endpoints."""
    token = raw_client.post("/api/v1/auth/login", json={
        "email": "test@pos.local",
        "password": "secret123",
    }).json()["access_token"]

    resp = raw_client.get(
        "/api/v1/products/",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200


def test_no_token_returns_401(raw_client):
    resp = raw_client.get("/api/v1/products/")
    assert resp.status_code == 401


def test_invalid_token_returns_401(raw_client):
    resp = raw_client.get(
        "/api/v1/products/",
        headers={"Authorization": "Bearer thisisnotavalidtoken"},
    )
    assert resp.status_code == 401


def test_malformed_auth_header_returns_401(raw_client):
    resp = raw_client.get(
        "/api/v1/products/",
        headers={"Authorization": "NotBearer sometoken"},
    )
    assert resp.status_code == 401   # auto_error=False returns 401 for any bad/missing token


# ── Permissions in login response ─────────────────────────────────────────────

def test_login_response_includes_permissions_field(raw_client, auth_user):
    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "test@pos.local",
        "password": "secret123",
    })
    assert resp.status_code == 200
    assert "permissions" in resp.json()


def test_login_returns_null_permissions_when_not_set(raw_client, auth_user):
    """User with no custom permissions gets null — frontend falls back to role defaults."""
    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "test@pos.local",
        "password": "secret123",
    })
    assert resp.json()["permissions"] is None


def test_login_returns_custom_permissions(raw_client, db):
    """User with stored permissions gets them back in the login response."""
    import json as _json
    from app.core.security import hash_password
    from app.models.user import User
    from app.core.deps import DEFAULT_TENANT_ID

    user = User(
        tenant_id=DEFAULT_TENANT_ID,
        email="perm@pos.local",
        password_hash=hash_password("permpass1"),
        name="Perm User",
        role="staff",
        permissions=_json.dumps(["Sell", "Products"]),
    )
    db.add(user)
    db.commit()

    resp = raw_client.post("/api/v1/auth/login", json={
        "email": "perm@pos.local",
        "password": "permpass1",
    })
    assert resp.status_code == 200
    assert set(resp.json()["permissions"]) == {"Sell", "Products"}
