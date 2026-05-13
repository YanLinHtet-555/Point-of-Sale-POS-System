"""
Test cases for /api/v1/returns/ (lookup + processing).
"""
import pytest
from app.models.product import Product as ProductModel


# ── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture()
def product(client):
    return client.post("/api/v1/products/", json={
        "name": "Orange Juice",
        "price": 400,
        "stock_qty": 20,
    }).json()


@pytest.fixture()
def order(client, product):
    """A completed order with 3 units of product."""
    return client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 3}],
    }).json()


def _lookup(client, order):
    """Helper: fetch lookup data and return the first line item."""
    data = client.get(f"/api/v1/returns/lookup/{order['receipt_code']}").json()
    return data, data["items"][0]


# ── Lookup ────────────────────────────────────────────────────────────────────

def test_lookup_valid_receipt(client, order, product):
    data, item = _lookup(client, order)
    assert data["total_amount"] == pytest.approx(1200.0)   # 400 * 3
    assert item["product_name"] == "Orange Juice"
    assert item["qty"] == 3
    assert item["returnable_qty"] == 3
    assert item["returned_qty"] == 0
    assert "order_item_id" in item


def test_lookup_nonexistent_code_returns_404(client):
    resp = client.get("/api/v1/returns/lookup/000000000000")
    assert resp.status_code == 404


# ── Process return ────────────────────────────────────────────────────────────

def test_return_to_inventory_adds_stock(client, order, product, db):
    stock_before = product["stock_qty"]   # 20 (checkout doesn't decrement)
    _, item = _lookup(client, order)

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 2, "defect_qty": 0}],
    })
    assert resp.status_code == 201
    body = resp.json()
    assert float(body["total_refund"]) == pytest.approx(800.0)   # 400 * 2
    assert body["items_count"] == 1

    db.expire_all()
    updated = db.query(ProductModel).filter_by(name="Orange Juice").first()
    assert updated.stock_qty == stock_before + 2


def test_return_as_defect_does_not_add_stock(client, order, product, db):
    stock_before = product["stock_qty"]
    _, item = _lookup(client, order)

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 0, "defect_qty": 1}],
    })
    assert resp.status_code == 201
    assert float(resp.json()["total_refund"]) == pytest.approx(400.0)

    db.expire_all()
    updated = db.query(ProductModel).filter_by(name="Orange Juice").first()
    assert updated.stock_qty == stock_before   # defect → no stock change


def test_return_mixed_inventory_and_defect(client, order):
    _, item = _lookup(client, order)

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 1, "defect_qty": 2}],
    })
    assert resp.status_code == 201
    # 1 inventory + 2 defect = 3 total → 400 * 3 = 1200
    assert float(resp.json()["total_refund"]) == pytest.approx(1200.0)


def test_return_over_ordered_qty_returns_400(client, order):
    _, item = _lookup(client, order)

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 10, "defect_qty": 0}],
    })
    assert resp.status_code == 400


def test_return_no_items_returns_400(client, order):
    """Sending zero-qty lines should result in 400 (no items selected)."""
    _, item = _lookup(client, order)

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 0, "defect_qty": 0}],
    })
    assert resp.status_code == 400


def test_return_unknown_order_returns_404(client):
    import uuid
    resp = client.post("/api/v1/returns/", json={
        "order_id": str(uuid.uuid4()),
        "items": [],
    })
    assert resp.status_code == 404


def test_cannot_return_more_than_ordered_across_two_calls(client, order):
    """Second return beyond remaining qty should be rejected."""
    _, item = _lookup(client, order)
    oid = item["order_item_id"]

    client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": oid, "inventory_qty": 3, "defect_qty": 0}],
    })

    resp = client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": oid, "inventory_qty": 1, "defect_qty": 0}],
    })
    assert resp.status_code == 400


# ── List returns ──────────────────────────────────────────────────────────────

def test_list_returns_empty(client):
    resp = client.get("/api/v1/returns/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_list_returns_after_processing(client, order):
    _, item = _lookup(client, order)
    client.post("/api/v1/returns/", json={
        "order_id": order["id"],
        "items": [{"order_item_id": item["order_item_id"], "inventory_qty": 1, "defect_qty": 0}],
    })
    resp = client.get("/api/v1/returns/")
    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["total_refund"] == pytest.approx(400.0)
