"""
Test cases for /api/v1/sales/ (checkout + listing).
"""
import pytest


# ── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture()
def product(client):
    return client.post("/api/v1/products/", json={
        "name": "Mineral Water",
        "price": 300,
        "stock_qty": 50,
    }).json()


@pytest.fixture()
def product_b(client):
    return client.post("/api/v1/products/", json={
        "name": "Energy Drink",
        "price": 800,
        "stock_qty": 20,
    }).json()


# ── Checkout ──────────────────────────────────────────────────────────────────

def test_checkout_single_item(client, product):
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 2}],
    })
    assert resp.status_code == 201
    body = resp.json()
    assert "id" in body
    assert float(body["total_amount"]) == 600.0   # 300 * 2


def test_checkout_multiple_items(client, product, product_b):
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [
            {"product_id": product["id"],   "qty": 1},
            {"product_id": product_b["id"], "qty": 2},
        ],
    })
    assert resp.status_code == 201
    assert float(resp.json()["total_amount"]) == 1900.0   # 300 + 800*2


def test_checkout_exact_stock_succeeds(client, product):
    """Buying exactly the available stock should succeed."""
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 50}],
    })
    assert resp.status_code == 201


def test_checkout_over_stock_returns_400(client, product):
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 9999}],
    })
    assert resp.status_code == 400
    assert "Insufficient stock" in resp.json()["detail"]


def test_checkout_zero_stock_returns_400(client):
    empty = client.post("/api/v1/products/", json={
        "name": "Out-Of-Stock", "price": 100, "stock_qty": 0,
    }).json()
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": empty["id"], "qty": 1}],
    })
    assert resp.status_code == 400


def test_checkout_unknown_product_returns_404(client):
    import uuid
    resp = client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": str(uuid.uuid4()), "qty": 1}],
    })
    assert resp.status_code == 404


# ── Listing ───────────────────────────────────────────────────────────────────

def test_list_empty(client):
    resp = client.get("/api/v1/sales/")
    assert resp.status_code == 200
    assert resp.json() == []


def test_list_shows_completed_order(client, product):
    client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 1}],
    })
    resp = client.get("/api/v1/sales/")
    assert resp.status_code == 200
    orders = resp.json()
    assert len(orders) == 1
    order = orders[0]
    assert "receipt_code" in order
    assert len(order["receipt_code"]) == 12
    assert order["items"][0]["product_name"] == "Mineral Water"
    assert order["items"][0]["qty"] == 1


def test_list_period_param_accepted(client, product):
    """All period values must return 200."""
    client.post("/api/v1/sales/checkout", json={
        "items": [{"product_id": product["id"], "qty": 1}],
    })
    for period in ["all", "week", "month", "year"]:
        resp = client.get(f"/api/v1/sales/?period={period}")
        assert resp.status_code == 200, f"period={period} failed"
