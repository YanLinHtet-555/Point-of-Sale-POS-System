import { useEffect, useRef, useState } from "react";
import { getProducts, restockProduct, getCategories, getBranches } from "../api";

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Inventory() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [products, setProducts]       = useState([]);
  const [loading, setLoading]         = useState(true);
  const [restocking, setRestocking]   = useState(null);
  const [restockQty, setRestockQty]   = useState("");
  const [restockNote, setRestockNote] = useState("");
  const [saving, setSaving]           = useState(false);
  const [flash,      setFlash]      = useState(null);
  const [search,     setSearch]     = useState("");
  const [catFilter,  setCatFilter]  = useState("");
  const [categories, setCategories] = useState([]);
  const [branches,   setBranches]   = useState([]);
  const [branchFilter, setBranchFilter] = useState("");
  const qtyRef    = useRef(null);
  const searchRef = useRef(null);

  const load = (bId) => {
    setLoading(true);
    getProducts(bId || undefined).then(setProducts).finally(() => setLoading(false));
  };

  useEffect(() => {
    getCategories().then(setCategories);
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { load(branchFilter); }, [branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (restocking) setTimeout(() => qtyRef.current?.focus(), 50); }, [restocking]);

  const openRestock = (p) => { setRestocking(p); setRestockQty(""); setRestockNote(""); };

  const submitRestock = async () => {
    const qty = parseInt(restockQty, 10);
    if (!qty || qty <= 0) return;
    setSaving(true);
    try {
      await restockProduct(restocking.id, { qty, note: restockNote || null });
      setFlash({ id: restocking.id, ok: true });
      setRestocking(null);
      load(branchFilter);
      setTimeout(() => setFlash(null), 2500);
    } catch {
      setFlash({ id: restocking.id, ok: false });
      setTimeout(() => setFlash(null), 2500);
    } finally { setSaving(false); }
  };

  const low = products.filter(p => p.stock_qty <= p.reorder_level).length;

  const q        = search.trim().toLowerCase();
  const filtered = products.filter(p => {
    const matchText = !q ||
      p.name?.toLowerCase().includes(q) ||
      p.barcode?.toLowerCase().includes(q) ||
      p.category?.toLowerCase().includes(q);
    const matchCat = !catFilter || p.category === catFilter;
    return matchText && matchCat;
  });

  const selectedBranchName = branches.find(b => b.id === branchFilter)?.name;

  return (
    <div className="page-enter" style={{ maxWidth: 900 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, gap: 14 }}>
        <div style={{ flexShrink: 0 }}>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "var(--text)" }}>Inventory</h2>
          {selectedBranchName && (
            <span style={{ fontSize: 12, color: "var(--primary)", fontWeight: 500 }}>{selectedBranchName}</span>
          )}
          {low > 0 && (
            <span style={{ color: "var(--danger)", fontSize: 12, fontWeight: 600, marginTop: 2, display: "block" }}>
              {low} product{low > 1 ? "s" : ""} need restocking
            </span>
          )}
        </div>

        {/* Search */}
        <div style={{ flex: 1, position: "relative" }}>
          <span style={{
            position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)",
            color: "var(--text-light)", fontSize: 14, pointerEvents: "none",
          }}>⌕</span>
          <input
            ref={searchRef}
            type="text"
            placeholder="Search by name, barcode or category…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 30, width: "100%", boxSizing: "border-box" }}
          />
          {search && (
            <button
              onClick={() => { setSearch(""); searchRef.current?.focus(); }}
              style={{
                position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)",
                background: "none", border: "none", cursor: "pointer",
                color: "var(--text-light)", fontSize: 16, padding: 0, lineHeight: 1,
              }}
            >×</button>
          )}
        </div>

        {/* Category filter */}
        <select
          value={catFilter}
          onChange={e => setCatFilter(e.target.value)}
          style={{ flexShrink: 0, width: 150 }}
        >
          <option value="">All Categories</option>
          {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>

        {/* Branch filter — admin only */}
        {isAdmin && branches.length > 0 && (
          <select
            value={branchFilter}
            onChange={e => setBranchFilter(e.target.value)}
            style={{ flexShrink: 0, width: 160 }}
          >
            <option value="">All Branches</option>
            {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}

        <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 8 }}>
          {(q || catFilter) && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {filtered.length} result{filtered.length !== 1 ? "s" : ""}
            </span>
          )}
          <button onClick={() => load(branchFilter)} style={{ background: "var(--primary)", color: "#fff", borderRadius: "var(--radius-sm)", padding: "6px 16px" }}>
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</p>
      ) : (
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)",
          borderRadius: "var(--radius)", overflow: "auto", boxShadow: "var(--shadow-xs)",
        }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 780 }}>
            <thead>
              <tr style={{ background: "var(--surface-3)" }}>
                <th style={th}>Product</th>
                <th style={th}>Category</th>
                <th style={{ ...th, textAlign: "center" }}>Barcode</th>
                <th style={{ ...th, textAlign: "center" }}>Unit</th>
                <th style={{ ...th, textAlign: "center" }}>Price</th>
                <th style={{ ...th, textAlign: "center" }}>Stock</th>
                <th style={{ ...th, textAlign: "center" }}>Reorder At</th>
                <th style={{ ...th, textAlign: "center" }}>Status</th>
                <th style={{ ...th, textAlign: "center" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, i) => {
                const isLow = p.stock_qty <= p.reorder_level;
                const isOut = p.stock_qty === 0;
                return (
                  <tr key={p.id} style={{
                    background: isOut ? "var(--danger-bg)" : isLow ? "var(--warning-bg)" : i % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                    borderTop: "1px solid var(--border-2)",
                  }}>
                    <td style={{ ...td, fontWeight: 500, color: "var(--text)" }}>{p.name}</td>
                    <td style={td}>
                      {p.category
                        ? <span style={badge}>{p.category}</span>
                        : <span style={{ color: "var(--text-light)" }}>—</span>}
                    </td>
                    <td style={{ ...td, textAlign: "center", color: "var(--text-light)", fontFamily: "monospace" }}>
                      {p.barcode || "—"}
                    </td>
                    <td style={{ ...td, textAlign: "center" }}>
                      {p.unit
                        ? <span style={badge}>{p.unit}</span>
                        : <span style={{ color: "var(--text-light)" }}>—</span>}
                    </td>
                    <td style={{ ...td, textAlign: "center", color: "var(--text-2)" }}>{Number(p.price).toLocaleString()} ks</td>
                    <td style={{ ...td, textAlign: "center", fontWeight: 700, fontSize: 14,
                      color: isOut ? "var(--danger)" : isLow ? "var(--warning)" : "var(--success)",
                    }}>
                      {p.stock_qty}
                    </td>
                    <td style={{ ...td, textAlign: "center", color: "var(--text-muted)" }}>{p.reorder_level}</td>
                    <td style={{ ...td, textAlign: "center" }}>
                      {isOut
                        ? <span className="badge" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Out of Stock</span>
                        : isLow
                        ? <span className="badge" style={{ background: "var(--warning-bg)", color: "var(--warning)" }}>Low</span>
                        : <span className="badge" style={{ background: "var(--success-bg)", color: "var(--success)" }}>OK</span>}
                    </td>
                    <td style={{ ...td, textAlign: "center" }}>
                      {flash?.id === p.id && (
                        <span style={{ color: flash.ok ? "var(--success)" : "var(--danger)", fontWeight: 600, fontSize: 12 }}>
                          {flash.ok ? "Restocked" : "Failed"}
                        </span>
                      )}
                      {(!flash || flash.id !== p.id) && (
                        <button onClick={() => openRestock(p)} style={{
                          background: isLow ? "var(--danger)" : "var(--primary)",
                          color: "#fff", borderRadius: "var(--radius-sm)",
                          padding: "4px 12px", fontSize: 11, fontWeight: 500,
                        }}>Restock</button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-light)", fontSize: 13 }}>
                    {q ? `No products match "${search}".` : "No products found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Restock modal */}
      {restocking && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
          display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200,
          backdropFilter: "blur(2px)",
        }}>
          <div className="scale-in" style={{
            background: "var(--surface)", borderRadius: "var(--radius-lg)",
            padding: 28, width: 340,
            boxShadow: "var(--shadow-xl)", border: "1px solid var(--border)",
          }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 2 }}>
              Restock
            </div>
            <h3 style={{ margin: "0 0 18px", fontSize: 16, fontWeight: 600, color: "var(--text)" }}>{restocking.name}</h3>

            <label style={modalLbl}>Add Quantity</label>
            <input ref={qtyRef} type="number" min={1} value={restockQty}
              onChange={e => setRestockQty(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submitRestock()}
              placeholder="e.g. 50"
              style={{ marginBottom: 12 }} />

            <label style={modalLbl}>Note (optional)</label>
            <input type="text" value={restockNote}
              onChange={e => setRestockNote(e.target.value)}
              onKeyDown={e => e.key === "Enter" && submitRestock()}
              placeholder="e.g. From supplier"
              style={{ marginBottom: 20 }} />

            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setRestocking(null)} style={{
                flex: 1, background: "var(--surface-3)", color: "var(--text-2)", padding: "9px",
              }}>Cancel</button>
              <button onClick={submitRestock} disabled={saving || !restockQty} style={{
                flex: 2, background: "var(--primary)", color: "#fff", padding: "9px", fontWeight: 600,
              }}>{saving ? "Saving…" : "Confirm Restock"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const th       = { padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" };
const td       = { padding: "11px 14px" };
const modalLbl = { display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.05em" };
const badge    = { display: "inline-block", background: "var(--surface-3)", border: "1px solid var(--border)", borderRadius: 99, padding: "1px 8px", fontSize: 11, color: "var(--text-2)", fontWeight: 500 };
