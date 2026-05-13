"""
Test cases for /api/v1/users/ (CRUD + role restrictions + permissions).
"""
import uuid


# ── List ─────────────────────────────────────────────────────────────────────

def test_list_users_empty(client):
    resp = client.get("/api/v1/users/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_list_users_returns_created_users(client):
    client.post("/api/v1/users/", json={
        "name": "Alice", "email": "alice@pos.local",
        "password": "alicepass", "role": "staff",
    })
    resp = client.get("/api/v1/users/")
    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_staff_cannot_list_users(staff_client):
    resp = staff_client.get("/api/v1/users/")
    assert resp.status_code == 403


def test_unauthenticated_cannot_list_users(raw_client):
    resp = raw_client.get("/api/v1/users/")
    assert resp.status_code == 401


# ── Create ───────────────────────────────────────────────────────────────────

def test_create_user_staff_role(client):
    resp = client.post("/api/v1/users/", json={
        "name": "Bob", "email": "bob@pos.local",
        "password": "bobpass1", "role": "staff",
    })
    assert resp.status_code == 201
    body = resp.json()
    assert body["name"] == "Bob"
    assert body["email"] == "bob@pos.local"
    assert body["role"] == "staff"
    assert body["permissions"] is None
    assert "id" in body
    assert "created_at" in body


def test_create_user_admin_role(client):
    resp = client.post("/api/v1/users/", json={
        "name": "Carol", "email": "carol@pos.local",
        "password": "carolpass", "role": "admin",
    })
    assert resp.status_code == 201
    assert resp.json()["role"] == "admin"


def test_create_user_with_custom_permissions(client):
    resp = client.post("/api/v1/users/", json={
        "name": "Dave", "email": "dave@pos.local",
        "password": "davepass1", "role": "staff",
        "permissions": ["Sell", "Products"],
    })
    assert resp.status_code == 201
    assert set(resp.json()["permissions"]) == {"Sell", "Products"}


def test_create_user_default_role_is_staff(client):
    resp = client.post("/api/v1/users/", json={
        "name": "Eve", "email": "eve@pos.local",
        "password": "evepass1",
    })
    assert resp.status_code == 201
    assert resp.json()["role"] == "staff"


def test_create_duplicate_email_returns_409(client):
    client.post("/api/v1/users/", json={
        "name": "Frank", "email": "frank@pos.local",
        "password": "frankpass", "role": "staff",
    })
    resp = client.post("/api/v1/users/", json={
        "name": "Frank2", "email": "frank@pos.local",
        "password": "frankpass2", "role": "staff",
    })
    assert resp.status_code == 409


def test_create_user_missing_name_returns_422(client):
    resp = client.post("/api/v1/users/", json={
        "email": "noname@pos.local", "password": "pass123",
    })
    assert resp.status_code == 422


def test_create_user_missing_email_returns_422(client):
    resp = client.post("/api/v1/users/", json={
        "name": "No Email", "password": "pass123",
    })
    assert resp.status_code == 422


def test_create_user_weak_password_returns_422(client):
    resp = client.post("/api/v1/users/", json={
        "name": "Weak", "email": "weak@pos.local",
        "password": "abc",
    })
    assert resp.status_code == 422


def test_create_user_invalid_role_returns_422(client):
    resp = client.post("/api/v1/users/", json={
        "name": "X", "email": "x@pos.local",
        "password": "xpass123", "role": "superadmin",
    })
    assert resp.status_code == 422


def test_staff_cannot_create_user(staff_client):
    resp = staff_client.post("/api/v1/users/", json={
        "name": "Y", "email": "y@pos.local",
        "password": "ypass123", "role": "staff",
    })
    assert resp.status_code == 403


# ── Update ───────────────────────────────────────────────────────────────────

def test_update_user_name(client):
    uid = client.post("/api/v1/users/", json={
        "name": "OldName", "email": "old@pos.local",
        "password": "oldpass1", "role": "staff",
    }).json()["id"]
    resp = client.put(f"/api/v1/users/{uid}", json={"name": "NewName"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "NewName"


def test_update_user_role(client):
    uid = client.post("/api/v1/users/", json={
        "name": "Promote", "email": "promote@pos.local",
        "password": "promotepass", "role": "staff",
    }).json()["id"]
    resp = client.put(f"/api/v1/users/{uid}", json={"role": "admin"})
    assert resp.status_code == 200
    assert resp.json()["role"] == "admin"


def test_update_user_set_permissions(client):
    uid = client.post("/api/v1/users/", json={
        "name": "Perm", "email": "perm@pos.local",
        "password": "permpass1", "role": "staff",
    }).json()["id"]
    resp = client.put(f"/api/v1/users/{uid}", json={"permissions": ["Sell", "Sales History", "Returns"]})
    assert resp.status_code == 200
    assert set(resp.json()["permissions"]) == {"Sell", "Sales History", "Returns"}


def test_update_user_clear_permissions_resets_to_null(client):
    """Sending permissions=[] clears custom permissions (reverts to role defaults)."""
    uid = client.post("/api/v1/users/", json={
        "name": "Clear", "email": "clear@pos.local",
        "password": "clearpass1", "role": "staff",
        "permissions": ["Sell"],
    }).json()["id"]
    resp = client.put(f"/api/v1/users/{uid}", json={"permissions": []})
    assert resp.status_code == 200
    assert resp.json()["permissions"] is None


def test_update_user_not_found_returns_404(client):
    resp = client.put(f"/api/v1/users/{uuid.uuid4()}", json={"name": "Ghost"})
    assert resp.status_code == 404


def test_staff_cannot_update_user(staff_client):
    resp = staff_client.put(f"/api/v1/users/{uuid.uuid4()}", json={"name": "X"})
    assert resp.status_code == 403


# ── Delete ────────────────────────────────────────────────────────────────────

def test_delete_user(client):
    uid = client.post("/api/v1/users/", json={
        "name": "ToDelete", "email": "todelete@pos.local",
        "password": "delpass12", "role": "staff",
    }).json()["id"]
    resp = client.delete(f"/api/v1/users/{uid}")
    assert resp.status_code == 204
    ids = [u["id"] for u in client.get("/api/v1/users/").json()]
    assert uid not in ids


def test_delete_not_found_returns_404(client):
    resp = client.delete(f"/api/v1/users/{uuid.uuid4()}")
    assert resp.status_code == 404


def test_cannot_delete_self(client):
    """Admin cannot delete their own account."""
    # _fake_admin fixture id is "00000000-0000-0000-0000-000000000002"
    ADMIN_ID = "00000000-0000-0000-0000-000000000002"
    resp = client.delete(f"/api/v1/users/{ADMIN_ID}")
    assert resp.status_code == 400
    assert "own account" in resp.json()["detail"].lower()


def test_staff_cannot_delete_user(staff_client):
    resp = staff_client.delete(f"/api/v1/users/{uuid.uuid4()}")
    assert resp.status_code == 403
