/**
 * Unit tests for src/api.js
 *
 * Axios is mocked at the module level so every test controls what the HTTP
 * layer returns without making real network requests.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.hoisted runs before any module import, so the mock functions are ready
// when axios.create() is called during api.js module initialization.
const { mockGet, mockPost, mockPut, mockPatch, mockDelete } = vi.hoisted(() => ({
  mockGet:    vi.fn(),
  mockPost:   vi.fn(),
  mockPut:    vi.fn(),
  mockPatch:  vi.fn(),
  mockDelete: vi.fn(),
}));

vi.mock("axios", () => ({
  default: {
    create: () => ({
      get:    mockGet,
      post:   mockPost,
      put:    mockPut,
      patch:  mockPatch,
      delete: mockDelete,
      interceptors: {
        request:  { use: vi.fn() },
        response: { use: vi.fn() },
      },
    }),
  },
}));

import {
  getProducts,
  getAllProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductVisibility,
  checkout,
  getSales,
  restockProduct,
  getDefects,
  getReturns,
  lookupReturn,
  processReturn,
  getDashboard,
  getDashboardCharts,
  getCategories,
  createCategory,
  deleteCategory,
  getUnits,
  createUnit,
  deleteUnit,
  getProductNames,
  createProductName,
  deleteProductName,
  getBranches,
  createBranch,
  updateBranch,
  deleteBranch,
} from "../api";

// Reset call history between tests
beforeEach(() => vi.clearAllMocks());

// ── Products ──────────────────────────────────────────────────────────────────

describe("getProducts", () => {
  it("calls GET /products/ with empty params when no branchId", async () => {
    const products = [{ id: "1", name: "Cola", price: 500 }];
    mockGet.mockResolvedValueOnce({ data: products });

    const result = await getProducts();

    expect(mockGet).toHaveBeenCalledWith("/products/", { params: {} });
    expect(result).toEqual(products);
  });

  it("passes branch_id param when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getProducts("branch-123");

    expect(mockGet).toHaveBeenCalledWith("/products/", { params: { branch_id: "branch-123" } });
  });
});

describe("getAllProducts", () => {
  it("calls GET /products/ with all=true param", async () => {
    const products = [{ id: "1", name: "Cola", is_hidden: false }];
    mockGet.mockResolvedValueOnce({ data: products });

    const result = await getAllProducts();

    expect(mockGet).toHaveBeenCalledWith("/products/", { params: { all: true } });
    expect(result).toEqual(products);
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getAllProducts("branch-456");

    expect(mockGet).toHaveBeenCalledWith("/products/", { params: { all: true, branch_id: "branch-456" } });
  });
});

describe("toggleProductVisibility", () => {
  it("calls PATCH /products/{id}/visibility", async () => {
    const updated = { id: "abc", is_hidden: true };
    mockPatch.mockResolvedValueOnce({ data: updated });

    const result = await toggleProductVisibility("abc");

    expect(mockPatch).toHaveBeenCalledWith("/products/abc/visibility");
    expect(result).toEqual(updated);
  });
});

describe("createProduct", () => {
  it("calls POST /products/ with the payload and returns created product", async () => {
    const payload = { name: "Cola", price: 500 };
    const created = { id: "abc", ...payload };
    mockPost.mockResolvedValueOnce({ data: created });

    const result = await createProduct(payload);

    expect(mockPost).toHaveBeenCalledWith("/products/", payload);
    expect(result).toEqual(created);
  });
});

describe("updateProduct", () => {
  it("calls PUT /products/{id} with the payload", async () => {
    const updated = { id: "abc", name: "New Name", price: 999 };
    mockPut.mockResolvedValueOnce({ data: updated });

    const result = await updateProduct("abc", { name: "New Name", price: 999 });

    expect(mockPut).toHaveBeenCalledWith("/products/abc", { name: "New Name", price: 999 });
    expect(result).toEqual(updated);
  });
});

describe("deleteProduct", () => {
  it("calls DELETE /products/{id}", async () => {
    mockDelete.mockResolvedValueOnce({});

    await deleteProduct("abc");

    expect(mockDelete).toHaveBeenCalledWith("/products/abc");
  });
});

// ── Sales / Checkout ─────────────────────────────────────────────────────────

describe("checkout", () => {
  it("calls POST /sales/checkout with items and default discount 0", async () => {
    const items = [{ product_id: "p1", qty: 2 }];
    const order = { id: "o1", total_amount: 1000 };
    mockPost.mockResolvedValueOnce({ data: order });

    const result = await checkout(items);

    expect(mockPost).toHaveBeenCalledWith("/sales/checkout", { items, discount: 0 });
    expect(result).toEqual(order);
  });

  it("passes explicit discount value", async () => {
    const items = [{ product_id: "p1", qty: 1 }];
    mockPost.mockResolvedValueOnce({ data: { id: "o2", total_amount: 450 } });

    await checkout(items, 50);

    expect(mockPost).toHaveBeenCalledWith("/sales/checkout", { items, discount: 50 });
  });
});

describe("getSales", () => {
  it("calls GET /sales/ with default period=all", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getSales();

    expect(mockGet).toHaveBeenCalledWith("/sales/", { params: { period: "all" } });
  });

  it("passes custom period parameter", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getSales("month");

    expect(mockGet).toHaveBeenCalledWith("/sales/", { params: { period: "month" } });
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getSales("week", "branch-789");

    expect(mockGet).toHaveBeenCalledWith("/sales/", { params: { period: "week", branch_id: "branch-789" } });
  });
});

// ── Inventory ─────────────────────────────────────────────────────────────────

describe("restockProduct", () => {
  it("calls POST /inventory/{id}/restock with qty and note", async () => {
    const updated = { id: "p1", stock_qty: 50 };
    mockPost.mockResolvedValueOnce({ data: updated });

    const result = await restockProduct("p1", { qty: 10, note: "Reorder" });

    expect(mockPost).toHaveBeenCalledWith("/inventory/p1/restock", { qty: 10, note: "Reorder" });
    expect(result).toEqual(updated);
  });
});

// ── Returns ───────────────────────────────────────────────────────────────────

describe("lookupReturn", () => {
  it("calls GET /returns/lookup/{code}", async () => {
    const order = { id: "o1", items: [] };
    mockGet.mockResolvedValueOnce({ data: order });

    const result = await lookupReturn("123456789012");

    expect(mockGet).toHaveBeenCalledWith("/returns/lookup/123456789012");
    expect(result).toEqual(order);
  });
});

describe("processReturn", () => {
  it("calls POST /returns/ with the return payload", async () => {
    const payload = { order_id: "o1", items: [] };
    const response = { id: "r1", total_refund: 400 };
    mockPost.mockResolvedValueOnce({ data: response });

    const result = await processReturn(payload);

    expect(mockPost).toHaveBeenCalledWith("/returns/", payload);
    expect(result).toEqual(response);
  });
});

describe("getReturns", () => {
  it("calls GET /returns/ with empty params when no branchId", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    const result = await getReturns();

    expect(mockGet).toHaveBeenCalledWith("/returns/", { params: {} });
    expect(result).toEqual([]);
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getReturns("branch-abc");

    expect(mockGet).toHaveBeenCalledWith("/returns/", { params: { branch_id: "branch-abc" } });
  });
});

// ── Defects ───────────────────────────────────────────────────────────────────

describe("getDefects", () => {
  it("calls GET /defects/ with empty params when no branchId", async () => {
    const defects = [{ id: "d1", qty: 2 }];
    mockGet.mockResolvedValueOnce({ data: defects });

    const result = await getDefects();

    expect(mockGet).toHaveBeenCalledWith("/defects/", { params: {} });
    expect(result).toEqual(defects);
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: [] });

    await getDefects("branch-xyz");

    expect(mockGet).toHaveBeenCalledWith("/defects/", { params: { branch_id: "branch-xyz" } });
  });
});

// ── Dashboard ─────────────────────────────────────────────────────────────────

describe("getDashboard", () => {
  it("calls GET /dashboard/ with empty params when no branchId", async () => {
    const stats = { revenue: 10000, orders: 5 };
    mockGet.mockResolvedValueOnce({ data: stats });

    const result = await getDashboard();

    expect(mockGet).toHaveBeenCalledWith("/dashboard/", { params: {} });
    expect(result).toEqual(stats);
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: {} });

    await getDashboard("branch-001");

    expect(mockGet).toHaveBeenCalledWith("/dashboard/", { params: { branch_id: "branch-001" } });
  });
});

describe("getDashboardCharts", () => {
  it("calls GET /dashboard/charts with empty params when no branchId", async () => {
    mockGet.mockResolvedValueOnce({ data: {} });

    await getDashboardCharts();

    expect(mockGet).toHaveBeenCalledWith("/dashboard/charts", { params: {} });
  });

  it("includes branch_id when branchId provided", async () => {
    mockGet.mockResolvedValueOnce({ data: {} });

    await getDashboardCharts("branch-002");

    expect(mockGet).toHaveBeenCalledWith("/dashboard/charts", { params: { branch_id: "branch-002" } });
  });
});

// ── Catalog ───────────────────────────────────────────────────────────────────

describe("getCategories", () => {
  it("calls GET /categories/", async () => {
    mockGet.mockResolvedValueOnce({ data: [{ id: "c1", name: "Drinks" }] });
    const result = await getCategories();
    expect(mockGet).toHaveBeenCalledWith("/categories/");
    expect(result).toEqual([{ id: "c1", name: "Drinks" }]);
  });
});

describe("createCategory", () => {
  it("calls POST /categories/ with payload", async () => {
    const created = { id: "c1", name: "Drinks" };
    mockPost.mockResolvedValueOnce({ data: created });
    const result = await createCategory({ name: "Drinks" });
    expect(mockPost).toHaveBeenCalledWith("/categories/", { name: "Drinks" });
    expect(result).toEqual(created);
  });
});

describe("deleteCategory", () => {
  it("calls DELETE /categories/{id}", async () => {
    mockDelete.mockResolvedValueOnce({});
    await deleteCategory("c1");
    expect(mockDelete).toHaveBeenCalledWith("/categories/c1");
  });
});

describe("getUnits", () => {
  it("calls GET /units/", async () => {
    mockGet.mockResolvedValueOnce({ data: [{ id: "u1", name: "pcs" }] });
    const result = await getUnits();
    expect(mockGet).toHaveBeenCalledWith("/units/");
    expect(result).toEqual([{ id: "u1", name: "pcs" }]);
  });
});

describe("createUnit", () => {
  it("calls POST /units/ with payload", async () => {
    const created = { id: "u1", name: "pcs" };
    mockPost.mockResolvedValueOnce({ data: created });
    const result = await createUnit({ name: "pcs" });
    expect(mockPost).toHaveBeenCalledWith("/units/", { name: "pcs" });
    expect(result).toEqual(created);
  });
});

describe("deleteUnit", () => {
  it("calls DELETE /units/{id}", async () => {
    mockDelete.mockResolvedValueOnce({});
    await deleteUnit("u1");
    expect(mockDelete).toHaveBeenCalledWith("/units/u1");
  });
});

describe("getProductNames", () => {
  it("calls GET /product-names/", async () => {
    mockGet.mockResolvedValueOnce({ data: [{ id: "pn1", name: "Cola" }] });
    const result = await getProductNames();
    expect(mockGet).toHaveBeenCalledWith("/product-names/");
    expect(result).toEqual([{ id: "pn1", name: "Cola" }]);
  });
});

describe("createProductName", () => {
  it("calls POST /product-names/ with payload", async () => {
    const created = { id: "pn1", name: "Cola" };
    mockPost.mockResolvedValueOnce({ data: created });
    const result = await createProductName({ name: "Cola" });
    expect(mockPost).toHaveBeenCalledWith("/product-names/", { name: "Cola" });
    expect(result).toEqual(created);
  });
});

describe("deleteProductName", () => {
  it("calls DELETE /product-names/{id}", async () => {
    mockDelete.mockResolvedValueOnce({});
    await deleteProductName("pn1");
    expect(mockDelete).toHaveBeenCalledWith("/product-names/pn1");
  });
});

// ── Branches ─────────────────────────────────────────────────────────────────

describe("getBranches", () => {
  it("calls GET /branches/ and returns data", async () => {
    const branches = [{ id: "b1", name: "Branch A" }];
    mockGet.mockResolvedValueOnce({ data: branches });

    const result = await getBranches();

    expect(mockGet).toHaveBeenCalledWith("/branches/");
    expect(result).toEqual(branches);
  });
});

describe("createBranch", () => {
  it("calls POST /branches/ with payload", async () => {
    const created = { id: "b1", name: "Branch A" };
    mockPost.mockResolvedValueOnce({ data: created });

    const result = await createBranch({ name: "Branch A" });

    expect(mockPost).toHaveBeenCalledWith("/branches/", { name: "Branch A" });
    expect(result).toEqual(created);
  });
});

describe("updateBranch", () => {
  it("calls PUT /branches/{id} with payload", async () => {
    const updated = { id: "b1", name: "Branch B" };
    mockPut.mockResolvedValueOnce({ data: updated });

    const result = await updateBranch("b1", { name: "Branch B" });

    expect(mockPut).toHaveBeenCalledWith("/branches/b1", { name: "Branch B" });
    expect(result).toEqual(updated);
  });
});

describe("deleteBranch", () => {
  it("calls DELETE /branches/{id}", async () => {
    mockDelete.mockResolvedValueOnce({});

    await deleteBranch("b1");

    expect(mockDelete).toHaveBeenCalledWith("/branches/b1");
  });
});

// ── Error propagation ─────────────────────────────────────────────────────────

describe("error propagation", () => {
  it("getProducts rejects when axios throws", async () => {
    mockGet.mockRejectedValueOnce(new Error("Network Error"));

    await expect(getProducts()).rejects.toThrow("Network Error");
  });

  it("checkout rejects with server error response", async () => {
    const err = Object.assign(new Error("Bad Request"), {
      response: { status: 400, data: { detail: "Insufficient stock for 'Cola'" } },
    });
    mockPost.mockRejectedValueOnce(err);

    await expect(checkout([{ product_id: "p1", qty: 999 }])).rejects.toMatchObject({
      response: { status: 400 },
    });
  });
});
