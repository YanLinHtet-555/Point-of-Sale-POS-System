import { useState, useEffect, useRef } from "react";
import {
  getProducts, getAllProducts, createProduct, updateProduct, deleteProduct,
  toggleProductVisibility,
  getCategories, createCategory, deleteCategory,
  getUnits, createUnit, deleteUnit,
  getProductNames, createProductName, deleteProductName,
  getBranches,
} from "../api";
import BarcodeScanner from "../components/BarcodeScanner";

const EMPTY = { barcode: "", name: "", category: "", unit: "", cost_price: "", price: "", stock_qty: "", reorder_level: "5", branch_id: "" };

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Products() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [products,      setProducts]      = useState([]);
  const [categories,    setCategories]    = useState([]);
  const [units,         setUnits]         = useState([]);
  const [productNames,  setProductNames]  = useState([]);
  const [branches,      setBranches]      = useState([]);
  const [form,          setForm]          = useState(EMPTY);
  const [editing,       setEditing]       = useState(null);
  const [error,         setError]         = useState("");
  const [showManage,    setShowManage]    = useState(false);
  const [showCamera,    setShowCamera]    = useState(false);
  const [pendingScan,   setPendingScan]   = useState(null);
  const [branchFilter,  setBranchFilter]  = useState("");

  const barcodeRef = useRef(null);
  const nameRef    = useRef(null);

  const loadProducts = (bId) =>
    (isAdmin ? getAllProducts(bId || undefined) : getProducts())
      .then(setProducts)
      .catch(() => setError("Failed to load products"));

  const loadCategories   = () => getCategories().then(setCategories);
  const loadUnits        = () => getUnits().then(setUnits);
  const loadProductNames = () => getProductNames().then(setProductNames);

  useEffect(() => {
    loadCategories();
    loadUnits();
    loadProductNames();
    barcodeRef.current?.focus();
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { loadProducts(branchFilter); }, [branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBarcodeEnter = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const scanned = form.barcode.trim();
    if (!scanned) return;
    const existing = products.find(p => p.barcode === scanned);
    if (existing) {
      setEditing(existing.id);
      setForm({
        barcode:       existing.barcode || "",
        name:          existing.name,
        category:      existing.category || "",
        unit:          existing.unit || "",
        cost_price:    existing.cost_price ?? "",
        price:         existing.price,
        stock_qty:     existing.stock_qty,
        reorder_level: existing.reorder_level,
        branch_id:     existing.branch_id || "",
      });
    }
    nameRef.current?.focus();
  };

  const handleCameraScan = (code) => {
    setShowCamera(false);
    setPendingScan(code);
  };

  useEffect(() => {
    if (!pendingScan) return;
    const existing = products.find(p => p.barcode === pendingScan);
    if (existing) {
      setEditing(existing.id);
      setForm({
        barcode:       existing.barcode || "",
        name:          existing.name,
        category:      existing.category || "",
        unit:          existing.unit || "",
        cost_price:    existing.cost_price ?? "",
        price:         existing.price,
        stock_qty:     existing.stock_qty,
        reorder_level: existing.reorder_level,
        branch_id:     existing.branch_id || "",
      });
    } else {
      setForm(prev => ({ ...prev, barcode: pendingScan }));
    }
    setPendingScan(null);
    nameRef.current?.focus();
  }, [pendingScan]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const data = {
      name:          form.name,
      category:      form.category || null,
      unit:          form.unit || null,
      stock_qty:     parseInt(form.stock_qty) || 0,
      reorder_level: parseInt(form.reorder_level) || 5,
      barcode:       form.barcode.trim() || null,
    };
    if (isAdmin) {
      data.cost_price = parseFloat(form.cost_price) || 0;
      data.price      = parseFloat(form.price) || 0;
      data.branch_id  = form.branch_id || null;
    }
    try {
      if (editing) { await updateProduct(editing, data); setEditing(null); }
      else          { await createProduct(data); }
      setForm(EMPTY);
      loadProducts(branchFilter);
      barcodeRef.current?.focus();
    } catch (err) {
      setError(err.response?.data?.detail || "Error saving product");
    }
  };

  const handleEdit = (p) => {
    setEditing(p.id);
    setForm({
      barcode:       p.barcode || "",
      name:          p.name,
      category:      p.category || "",
      unit:          p.unit || "",
      cost_price:    p.cost_price ?? "",
      price:         p.price,
      stock_qty:     p.stock_qty,
      reorder_level: p.reorder_level,
      branch_id:     p.branch_id || "",
    });
    barcodeRef.current?.focus();
  };
  const handleCancel = () => { setEditing(null); setForm(EMPTY); barcodeRef.current?.focus(); };
  const handleDelete = async (id) => {
    if (!confirm("Delete this product?")) return;
    try {
      await deleteProduct(id);
      loadProducts(branchFilter);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete product");
    }
  };

  const handleToggleHidden = async (id) => {
    try {
      const updated = await toggleProductVisibility(id);
      setProducts(prev => prev.map(p => p.id === updated.id ? { ...p, is_hidden: updated.is_hidden } : p));
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update visibility");
    }
  };

  const f = (k) => ({ onChange: e => setForm(p => ({ ...p, [k]: e.target.value })), value: form[k] });

  // Form grid columns
  const gridCols = isAdmin
    ? "140px 1fr 130px 100px 110px 92px 92px 80px 92px auto"
    : "140px 1fr 130px 100px 80px auto";

  const selectedBranchName = branches.find(b => b.id === branchFilter)?.name;

  return (
    <div className="page-enter" style={{ maxWidth: 1200, margin: "0 auto" }}>
      {showCamera && (
        <BarcodeScanner onScan={handleCameraScan} onClose={() => setShowCamera(false)} />
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, color: "var(--text)", fontSize: 20, fontWeight: 600 }}>Products</h2>
          {selectedBranchName && (
            <div style={{ fontSize: 12, color: "var(--primary)", fontWeight: 500, marginTop: 2 }}>{selectedBranchName}</div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {!isAdmin && (
            <span style={{
              fontSize: 12, color: "var(--text-muted)",
              background: "var(--surface-3)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-sm)", padding: "4px 10px",
            }}>
              Price editing — admin only
            </span>
          )}
          {/* Branch filter — admin only */}
          {isAdmin && branches.length > 0 && (
            <select
              value={branchFilter}
              onChange={e => setBranchFilter(e.target.value)}
              style={{ width: 180 }}
            >
              <option value="">All Branches</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          <button
            onClick={() => setShowCamera(true)}
            style={{
              background: "var(--primary)", color: "#ffffff",
              border: "none", borderRadius: "var(--radius-sm)",
              padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
              display: "flex", alignItems: "center", gap: 5,
            }}
          >
            📷 Camera Scan
          </button>
          {isAdmin && (
            <button
              onClick={() => setShowManage(true)}
              style={{
                background: "var(--primary)", color: "#ffffff",
                border: "none", borderRadius: "var(--radius-sm)",
                padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
              }}
            >
              ⚙ Manage Catalog
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{
        background: "var(--surface)", borderRadius: "var(--radius)",
        padding: "16px 18px", marginBottom: 20,
        display: "grid", gridTemplateColumns: gridCols,
        gap: 10, alignItems: "end",
        boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
      }}>
        {/* Barcode */}
        <div>
          <label style={lbl}>Barcode</label>
          <input ref={barcodeRef} type="text" placeholder="Scan or type"
            {...f("barcode")} onKeyDown={handleBarcodeEnter}
            style={{ borderColor: "var(--primary)" }} />
        </div>

        {/* Name */}
        <div>
          <label style={lbl}>Product</label>
          <select ref={nameRef} required {...f("name")}>
            <option value="">— select —</option>
            {productNames.map(pn => <option key={pn.id} value={pn.name}>{pn.name}</option>)}
            {form.name && !productNames.find(pn => pn.name === form.name) && (
              <option value={form.name}>{form.name}</option>
            )}
          </select>
        </div>

        {/* Category */}
        <div>
          <label style={lbl}>Category</label>
          <select {...f("category")}>
            <option value="">— none —</option>
            {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
            {form.category && !categories.find(c => c.name === form.category) && (
              <option value={form.category}>{form.category}</option>
            )}
          </select>
        </div>

        {/* Unit */}
        <div>
          <label style={lbl}>Unit</label>
          <select {...f("unit")}>
            <option value="">— none —</option>
            {units.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
            {form.unit && !units.find(u => u.name === form.unit) && (
              <option value={form.unit}>{form.unit}</option>
            )}
          </select>
        </div>

        {/* Branch — admin only */}
        {isAdmin && (
          <div>
            <label style={lbl}>Branch</label>
            <select {...f("branch_id")}>
              <option value="">— unassigned —</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        )}

        {/* Basic Price — admin only */}
        {isAdmin && (
          <div>
            <label style={lbl}>Basic (ks)</label>
            <input type="number" placeholder="0" min="0" step="0.01" {...f("cost_price")} />
          </div>
        )}

        {/* Selling Price — admin only */}
        {isAdmin && (
          <div>
            <label style={lbl}>Selling (ks)</label>
            <input type="number" placeholder="0" required min="0" step="0.01" {...f("price")} />
          </div>
        )}

        {/* Stock */}
        <div>
          <label style={lbl}>Stock</label>
          <input type="number" placeholder="0" min="0" {...f("stock_qty")} />
        </div>

        {/* Reorder level — admin only */}
        {isAdmin && (
          <div>
            <label style={lbl}>Reorder At</label>
            <input type="number" placeholder="5" min="0" {...f("reorder_level")} />
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: "flex", gap: 6 }}>
          <button type="submit" style={{ background: "var(--primary)", color: "#fff", fontWeight: 600 }}>
            {editing ? "Update" : "Add"}
          </button>
          {editing && (
            <button type="button" onClick={handleCancel}
              style={{ background: "var(--surface-3)", color: "var(--text-2)" }}>Cancel</button>
          )}
        </div>
      </form>

      {error && <p style={{ color: "var(--danger)", marginBottom: 12, fontSize: 13 }}>{error}</p>}

      <div style={{
        background: "var(--surface)", borderRadius: "var(--radius)",
        overflow: "auto", boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
      }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 700 }}>
          <thead>
            <tr style={{ background: "var(--surface-3)" }}>
              <th style={th}>Barcode</th>
              <th style={th}>Product</th>
              <th style={th}>Category</th>
              <th style={th}>Unit</th>
              {isAdmin && <th style={th}>Branch</th>}
              {isAdmin && <th style={th}>Basic Price</th>}
              <th style={th}>Selling Price</th>
              <th style={th}>Stock</th>
              {isAdmin && <th style={th}>Reorder At</th>}
              {isAdmin && <th style={th}>Visibility</th>}
              <th style={th}></th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => {
              const branchName = branches.find(b => b.id === p.branch_id)?.name;
              return (
                <tr key={p.id} style={{ borderTop: "1px solid var(--border-2)" }}>
                  <td style={{ ...td, color: "var(--text-light)", fontFamily: "monospace" }}>{p.barcode || "—"}</td>
                  <td style={{ ...td, fontWeight: 500, color: "var(--text)" }}>{p.name}</td>
                  <td style={td}>
                    {p.category ? <span style={badge}>{p.category}</span> : <span style={{ color: "var(--text-light)" }}>—</span>}
                  </td>
                  <td style={td}>
                    {p.unit ? <span style={badge}>{p.unit}</span> : <span style={{ color: "var(--text-light)" }}>—</span>}
                  </td>
                  {isAdmin && (
                    <td style={td}>
                      {branchName
                        ? <span style={{ ...badge, background: "var(--primary-light)", color: "var(--primary)", borderColor: "#bfdbfe" }}>{branchName}</span>
                        : <span style={{ color: "var(--text-light)", fontSize: 12 }}>—</span>}
                    </td>
                  )}
                  {isAdmin && (
                    <td style={{ ...td, color: "var(--text-muted)" }}>
                      {p.cost_price != null ? `${Number(p.cost_price).toLocaleString()} ks` : "—"}
                    </td>
                  )}
                  <td style={td}>{Number(p.price).toLocaleString()} ks</td>
                  <td style={td}>
                    <span style={{ color: p.stock_qty <= p.reorder_level ? "var(--danger)" : "var(--success)", fontWeight: 600 }}>
                      {p.stock_qty}
                    </span>
                  </td>
                  {isAdmin && <td style={{ ...td, color: "var(--text-muted)" }}>{p.reorder_level}</td>}
                  {isAdmin && (
                    <td style={td}>
                      <button
                        onClick={() => handleToggleHidden(p.id)}
                        style={{
                          background: p.is_hidden ? "var(--warning-bg)" : "var(--success-bg)",
                          color: p.is_hidden ? "var(--warning)" : "var(--success)",
                          border: `1px solid ${p.is_hidden ? "#fde68a" : "#bbf7d0"}`,
                          borderRadius: "var(--radius-sm)",
                          padding: "3px 10px", fontSize: 11, fontWeight: 600,
                        }}
                      >
                        {p.is_hidden ? "Hidden" : "Visible"}
                      </button>
                    </td>
                  )}
                  <td style={{ ...td, display: "flex", gap: 6 }}>
                    <button onClick={() => handleEdit(p)}
                      style={{ background: "var(--primary-light)", color: "var(--primary)", border: "1px solid #bfdbfe" }}>
                      Edit
                    </button>
                    {isAdmin && (
                      <button onClick={() => handleDelete(p.id)}
                        style={{ background: "var(--danger-bg)", color: "var(--danger)", border: "1px solid #fecaca" }}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {products.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 11 : 7} style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-light)", fontSize: 13 }}>
                  No products yet. Add one above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Manage Categories & Units modal ── */}
      {showManage && (
        <ManageModal
          categories={categories}
          units={units}
          productNames={productNames}
          onClose={() => setShowManage(false)}
          onCategoryCreated={() => loadCategories()}
          onCategoryDeleted={() => loadCategories()}
          onUnitCreated={() => loadUnits()}
          onUnitDeleted={() => loadUnits()}
          onProductNameCreated={() => loadProductNames()}
          onProductNameDeleted={() => loadProductNames()}
        />
      )}
    </div>
  );
}

function ManageModal({ categories, units, productNames, onClose, onCategoryCreated, onCategoryDeleted, onUnitCreated, onUnitDeleted, onProductNameCreated, onProductNameDeleted }) {
  const [newCat,  setNewCat]  = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newPn,   setNewPn]   = useState("");
  const [catErr,  setCatErr]  = useState("");
  const [unitErr, setUnitErr] = useState("");
  const [pnErr,   setPnErr]   = useState("");

  const addCategory = async () => {
    const name = newCat.trim();
    if (!name) return;
    setCatErr("");
    try {
      await createCategory({ name });
      setNewCat("");
      onCategoryCreated();
    } catch (e) {
      setCatErr(e.response?.data?.detail || "Error");
    }
  };

  const addUnit = async () => {
    const name = newUnit.trim();
    if (!name) return;
    setUnitErr("");
    try {
      await createUnit({ name });
      setNewUnit("");
      onUnitCreated();
    } catch (e) {
      setUnitErr(e.response?.data?.detail || "Error");
    }
  };

  const addProductName = async () => {
    const name = newPn.trim();
    if (!name) return;
    setPnErr("");
    try {
      await createProductName({ name });
      setNewPn("");
      onProductNameCreated();
    } catch (e) {
      setPnErr(e.response?.data?.detail || "Error");
    }
  };

  const colList = {
    border: "1px solid var(--border)", borderRadius: "var(--radius-sm)",
    maxHeight: 240, overflowY: "auto", marginBottom: 10,
  };

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 200, backdropFilter: "blur(2px)",
    }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="scale-in" style={{
        background: "var(--surface)", borderRadius: "var(--radius-lg)",
        padding: 28, width: 820, maxHeight: "80vh",
        boxShadow: "var(--shadow-xl)", border: "1px solid var(--border)",
        display: "flex", flexDirection: "column",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--text)" }}>Manage Catalog</h3>
          <button onClick={onClose} style={{
            background: "none", border: "none", cursor: "pointer",
            fontSize: 20, color: "var(--text-muted)", lineHeight: 1, padding: 0,
          }}>×</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 24, overflow: "auto", flex: 1 }}>
          {/* Product Names */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
              Product Names
            </div>
            <div style={colList}>
              {productNames.length === 0 && (
                <p style={{ padding: "14px 12px", margin: 0, color: "var(--text-light)", fontSize: 12 }}>No product names yet.</p>
              )}
              {productNames.map(pn => (
                <div key={pn.id} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", borderBottom: "1px solid var(--border-2)", fontSize: 13,
                }}>
                  <span style={{ color: "var(--text)" }}>{pn.name}</span>
                  <button
                    onClick={async () => { await deleteProductName(pn.id); onProductNameDeleted(); }}
                    title="Delete"
                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 16, lineHeight: 1, padding: "0 4px" }}
                  >×</button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                type="text" placeholder="New product name…" value={newPn}
                onChange={e => setNewPn(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addProductName()}
                style={{ flex: 1 }}
              />
              <button onClick={addProductName}
                style={{ background: "var(--primary)", color: "#fff", fontWeight: 600, padding: "0 14px" }}>
                Add
              </button>
            </div>
            {pnErr && <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 4 }}>{pnErr}</p>}
          </div>

          {/* Categories */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
              Categories
            </div>
            <div style={colList}>
              {categories.length === 0 && (
                <p style={{ padding: "14px 12px", margin: 0, color: "var(--text-light)", fontSize: 12 }}>No categories yet.</p>
              )}
              {categories.map(c => (
                <div key={c.id} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", borderBottom: "1px solid var(--border-2)", fontSize: 13,
                }}>
                  <span style={{ color: "var(--text)" }}>{c.name}</span>
                  <button
                    onClick={async () => { await deleteCategory(c.id); onCategoryDeleted(); }}
                    title="Delete"
                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 16, lineHeight: 1, padding: "0 4px" }}
                  >×</button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                type="text" placeholder="New category…" value={newCat}
                onChange={e => setNewCat(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addCategory()}
                style={{ flex: 1 }}
              />
              <button onClick={addCategory}
                style={{ background: "var(--primary)", color: "#fff", fontWeight: 600, padding: "0 14px" }}>
                Add
              </button>
            </div>
            {catErr && <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 4 }}>{catErr}</p>}
          </div>

          {/* Units */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
              Units
            </div>
            <div style={colList}>
              {units.length === 0 && (
                <p style={{ padding: "14px 12px", margin: 0, color: "var(--text-light)", fontSize: 12 }}>No units yet.</p>
              )}
              {units.map(u => (
                <div key={u.id} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "8px 12px", borderBottom: "1px solid var(--border-2)", fontSize: 13,
                }}>
                  <span style={{ color: "var(--text)" }}>{u.name}</span>
                  <button
                    onClick={async () => { await deleteUnit(u.id); onUnitDeleted(); }}
                    title="Delete"
                    style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 16, lineHeight: 1, padding: "0 4px" }}
                  >×</button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                type="text" placeholder="New unit…" value={newUnit}
                onChange={e => setNewUnit(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addUnit()}
                style={{ flex: 1 }}
              />
              <button onClick={addUnit}
                style={{ background: "var(--primary)", color: "#fff", fontWeight: 600, padding: "0 14px" }}>
                Add
              </button>
            </div>
            {unitErr && <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 4 }}>{unitErr}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

const lbl   = { fontSize: 11, fontWeight: 600, display: "block", marginBottom: 4, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" };
const th    = { padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" };
const td    = { padding: "11px 14px" };
const badge = { display: "inline-block", background: "var(--surface-3)", border: "1px solid var(--border)", borderRadius: 99, padding: "1px 8px", fontSize: 11, color: "var(--text-2)", fontWeight: 500 };
