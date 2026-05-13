"""
Tests for /categories/, /units/, and /product-names/ catalog endpoints.
"""
import uuid


# ── Categories ────────────────────────────────────────────────────────────────

def test_list_categories_empty(client):
    resp = client.get("/api/v1/categories/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_create_category(client):
    resp = client.post("/api/v1/categories/", json={"name": "Drinks"})
    assert resp.status_code == 201
    body = resp.json()
    assert body["name"] == "Drinks"
    assert "id" in body


def test_list_categories_returns_created(client):
    client.post("/api/v1/categories/", json={"name": "Snacks"})
    client.post("/api/v1/categories/", json={"name": "Drinks"})
    resp = client.get("/api/v1/categories/")
    names = [c["name"] for c in resp.json()]
    assert "Snacks" in names
    assert "Drinks" in names


def test_categories_sorted_alphabetically(client):
    client.post("/api/v1/categories/", json={"name": "Zzz"})
    client.post("/api/v1/categories/", json={"name": "Aaa"})
    resp = client.get("/api/v1/categories/")
    names = [c["name"] for c in resp.json()]
    assert names == sorted(names)


def test_create_duplicate_category_returns_409(client):
    client.post("/api/v1/categories/", json={"name": "Drinks"})
    resp = client.post("/api/v1/categories/", json={"name": "Drinks"})
    assert resp.status_code == 409


def test_create_category_trims_whitespace(client):
    resp = client.post("/api/v1/categories/", json={"name": "  Drinks  "})
    assert resp.status_code == 201
    assert resp.json()["name"] == "Drinks"


def test_create_category_empty_name_returns_422(client):
    resp = client.post("/api/v1/categories/", json={"name": ""})
    assert resp.status_code == 422


def test_delete_category(client):
    cid = client.post("/api/v1/categories/", json={"name": "ToDelete"}).json()["id"]
    resp = client.delete(f"/api/v1/categories/{cid}")
    assert resp.status_code == 204
    names = [c["name"] for c in client.get("/api/v1/categories/").json()]
    assert "ToDelete" not in names


def test_delete_category_not_found_returns_404(client):
    resp = client.delete(f"/api/v1/categories/{uuid.uuid4()}")
    assert resp.status_code == 404


def test_staff_can_list_categories(staff_client):
    resp = staff_client.get("/api/v1/categories/")
    assert resp.status_code == 200


def test_staff_cannot_create_category(staff_client):
    resp = staff_client.post("/api/v1/categories/", json={"name": "Forbidden"})
    assert resp.status_code == 403


def test_staff_cannot_delete_category(db, staff_client):
    from app.models.catalog import Category
    from app.core.deps import DEFAULT_TENANT_ID
    cat = Category(tenant_id=DEFAULT_TENANT_ID, name="AdminCreated")
    db.add(cat); db.commit()
    assert staff_client.delete(f"/api/v1/categories/{cat.id}").status_code == 403


# ── Units ─────────────────────────────────────────────────────────────────────

def test_list_units_empty(client):
    resp = client.get("/api/v1/units/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_create_unit(client):
    resp = client.post("/api/v1/units/", json={"name": "pcs"})
    assert resp.status_code == 201
    assert resp.json()["name"] == "pcs"


def test_units_sorted_alphabetically(client):
    client.post("/api/v1/units/", json={"name": "kg"})
    client.post("/api/v1/units/", json={"name": "box"})
    names = [u["name"] for u in client.get("/api/v1/units/").json()]
    assert names == sorted(names)


def test_create_duplicate_unit_returns_409(client):
    client.post("/api/v1/units/", json={"name": "pcs"})
    resp = client.post("/api/v1/units/", json={"name": "pcs"})
    assert resp.status_code == 409


def test_create_unit_empty_name_returns_422(client):
    resp = client.post("/api/v1/units/", json={"name": ""})
    assert resp.status_code == 422


def test_delete_unit(client):
    uid = client.post("/api/v1/units/", json={"name": "bottle"}).json()["id"]
    assert client.delete(f"/api/v1/units/{uid}").status_code == 204
    names = [u["name"] for u in client.get("/api/v1/units/").json()]
    assert "bottle" not in names


def test_delete_unit_not_found_returns_404(client):
    resp = client.delete(f"/api/v1/units/{uuid.uuid4()}")
    assert resp.status_code == 404


def test_staff_can_list_units(staff_client):
    assert staff_client.get("/api/v1/units/").status_code == 200


def test_staff_cannot_create_unit(staff_client):
    assert staff_client.post("/api/v1/units/", json={"name": "kg"}).status_code == 403


def test_staff_cannot_delete_unit(db, staff_client):
    from app.models.catalog import Unit
    from app.core.deps import DEFAULT_TENANT_ID
    unit = Unit(tenant_id=DEFAULT_TENANT_ID, name="litre")
    db.add(unit); db.commit()
    assert staff_client.delete(f"/api/v1/units/{unit.id}").status_code == 403


# ── Product Names ─────────────────────────────────────────────────────────────

def test_list_product_names_empty(client):
    resp = client.get("/api/v1/product-names/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_create_product_name(client):
    resp = client.post("/api/v1/product-names/", json={"name": "Coca-Cola"})
    assert resp.status_code == 201
    body = resp.json()
    assert body["name"] == "Coca-Cola"
    assert "id" in body


def test_list_product_names_returns_created(client):
    client.post("/api/v1/product-names/", json={"name": "Pepsi"})
    client.post("/api/v1/product-names/", json={"name": "Sprite"})
    names = [pn["name"] for pn in client.get("/api/v1/product-names/").json()]
    assert "Pepsi" in names
    assert "Sprite" in names


def test_product_names_sorted_alphabetically(client):
    client.post("/api/v1/product-names/", json={"name": "Water"})
    client.post("/api/v1/product-names/", json={"name": "Cola"})
    names = [pn["name"] for pn in client.get("/api/v1/product-names/").json()]
    assert names == sorted(names)


def test_create_duplicate_product_name_returns_409(client):
    client.post("/api/v1/product-names/", json={"name": "Cola"})
    resp = client.post("/api/v1/product-names/", json={"name": "Cola"})
    assert resp.status_code == 409


def test_create_product_name_trims_whitespace(client):
    resp = client.post("/api/v1/product-names/", json={"name": "  Juice  "})
    assert resp.status_code == 201
    assert resp.json()["name"] == "Juice"


def test_create_product_name_empty_returns_422(client):
    resp = client.post("/api/v1/product-names/", json={"name": ""})
    assert resp.status_code == 422


def test_delete_product_name(client):
    pnid = client.post("/api/v1/product-names/", json={"name": "OldName"}).json()["id"]
    assert client.delete(f"/api/v1/product-names/{pnid}").status_code == 204
    names = [pn["name"] for pn in client.get("/api/v1/product-names/").json()]
    assert "OldName" not in names


def test_delete_product_name_not_found_returns_404(client):
    resp = client.delete(f"/api/v1/product-names/{uuid.uuid4()}")
    assert resp.status_code == 404


def test_staff_can_list_product_names(staff_client):
    assert staff_client.get("/api/v1/product-names/").status_code == 200


def test_staff_cannot_create_product_name(staff_client):
    assert staff_client.post("/api/v1/product-names/", json={"name": "NewItem"}).status_code == 403


def test_staff_cannot_delete_product_name(db, staff_client):
    from app.models.catalog import ProductName
    from app.core.deps import DEFAULT_TENANT_ID
    pn = ProductName(tenant_id=DEFAULT_TENANT_ID, name="AdminItem")
    db.add(pn); db.commit()
    assert staff_client.delete(f"/api/v1/product-names/{pn.id}").status_code == 403
