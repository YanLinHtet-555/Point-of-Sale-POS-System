"""
Test cases for /api/v1/inventory/{id}/restock.
"""
import uuid

import pytest


# ── Fixture ───────────────────────────────────────────────────────────────────

@pytest.fixture()
def product(client):
    return client.post("/api/v1/products/", json={
        "name": "Widget",
        "price": 500,
        "stock_qty": 10,
        "reorder_level": 5,
    }).json()


# ── Happy path ────────────────────────────────────────────────────────────────

def test_restock_increases_stock(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 20})
    assert resp.status_code == 200
    assert resp.json()["stock_qty"] == 30   # 10 + 20


def test_restock_single_unit(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 1})
    assert resp.status_code == 200
    assert resp.json()["stock_qty"] == 11


def test_restock_with_note(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={
        "qty": 5,
        "note": "Received from Supplier A",
    })
    assert resp.status_code == 200
    assert resp.json()["stock_qty"] == 15


def test_restock_returns_product_fields(client, product):
    body = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 1}).json()
    assert body["name"] == "Widget"
    assert body["reorder_level"] == 5
    assert "id" in body


def test_restock_multiple_times_cumulative(client, product):
    client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 10})
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 5})
    assert resp.json()["stock_qty"] == 25   # 10 + 10 + 5


# ── Validation errors ─────────────────────────────────────────────────────────

def test_restock_zero_qty_returns_422(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": 0})
    assert resp.status_code == 422


def test_restock_negative_qty_returns_422(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={"qty": -5})
    assert resp.status_code == 422


def test_restock_missing_qty_returns_422(client, product):
    resp = client.post(f"/api/v1/inventory/{product['id']}/restock", json={})
    assert resp.status_code == 422


# ── Not found ─────────────────────────────────────────────────────────────────

def test_restock_unknown_product_returns_404(client):
    resp = client.post(f"/api/v1/inventory/{uuid.uuid4()}/restock", json={"qty": 10})
    assert resp.status_code == 404
