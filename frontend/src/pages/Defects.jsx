import { useEffect, useState } from "react";
import { getDefects, getBranches } from "../api";

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Defects() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [defects, setDefects]             = useState([]);
  const [loading, setLoading]             = useState(true);
  const [expanded, setExpanded]           = useState(null);
  const [branches, setBranches]           = useState([]);
  const [branchFilter, setBranchFilter]   = useState("");

  const load = (bId) => {
    setLoading(true);
    getDefects(bId || undefined).then(setDefects).finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { load(branchFilter); }, [branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmt = (iso) => new Date(iso).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const totalQty   = defects.reduce((s, d) => s + d.qty, 0);
  const totalValue = defects.reduce((s, d) => s + d.qty * d.product_price, 0);

  const byProduct = defects.reduce((acc, d) => {
    const key = d.product_name;
    if (!acc[key]) acc[key] = { name: key, qty: 0, value: 0 };
    acc[key].qty   += d.qty;
    acc[key].value += d.qty * d.product_price;
    return acc;
  }, {});
  const productSummary = Object.values(byProduct).sort((a, b) => b.qty - a.qty);

  const selectedBranchName = branches.find(b => b.id === branchFilter)?.name;

  return (
    <div className="page-enter" style={{ maxWidth: 900 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "var(--text)" }}>Defects</h2>
          {selectedBranchName && (
            <div style={{ fontSize: 12, color: "var(--primary)", fontWeight: 500, marginTop: 2 }}>{selectedBranchName}</div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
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
          <button onClick={() => load(branchFilter)} style={{ background: "var(--primary)", color: "#fff", borderRadius: "var(--radius-sm)", padding: "6px 16px" }}>
            Refresh
          </button>
        </div>
      </div>

      {!loading && defects.length > 0 && (
        <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 24 }}>
          <div className="stat-card" style={{ "--card-accent": "var(--danger)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Records</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text)" }}>{defects.length}</div>
          </div>
          <div className="stat-card" style={{ "--card-accent": "var(--warning)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Defective Units</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text)" }}>{totalQty}</div>
          </div>
          <div className="stat-card" style={{ "--card-accent": "var(--text-muted)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>Estimated Loss</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text)" }}>{totalValue.toLocaleString()} ks</div>
          </div>
        </div>
      )}

      {loading ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</p>
      ) : defects.length === 0 ? (
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)",
          padding: 56, textAlign: "center", boxShadow: "var(--shadow-xs)",
        }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-2)", marginBottom: 4 }}>No defects recorded</div>
          <div style={{ fontSize: 12, color: "var(--text-light)" }}>Defective items from returns will appear here.</div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 20, alignItems: "start" }}>

          {/* Defect log */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
              Defect Log
            </div>
            <div className="anim-list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {defects.map(d => (
                <div key={d.id} style={{
                  background: "var(--surface)", border: "1px solid var(--border)",
                  borderRadius: "var(--radius)", overflow: "hidden", boxShadow: "var(--shadow-xs)",
                }}>
                  <div
                    onClick={() => setExpanded(prev => prev === d.id ? null : d.id)}
                    style={{
                      display: "grid", gridTemplateColumns: "1fr auto",
                      alignItems: "center", padding: "12px 18px",
                      cursor: "pointer", userSelect: "none",
                      background: expanded === d.id ? "var(--warning-bg)" : "var(--surface)",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="badge" style={{ background: "var(--warning-bg)", color: "var(--warning)" }}>Defect</span>
                        <span style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>{d.product_name}</span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                        {fmt(d.created_at)}
                        {d.return_id && (
                          <span style={{ color: "var(--text-light)", marginLeft: 8 }}>
                            · Return #{d.return_id.slice(0, 8).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {d.reason && (
                        <div style={{ fontSize: 11, color: "var(--text-light)", marginTop: 2, fontStyle: "italic" }}>
                          "{d.reason}"
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: "var(--danger)" }}>{d.qty} unit{d.qty !== 1 ? "s" : ""}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {(d.qty * d.product_price).toLocaleString()} ks
                      </div>
                    </div>
                  </div>

                  {expanded === d.id && (
                    <div style={{ borderTop: "1px solid var(--border)", background: "var(--surface-2)", padding: "10px 18px" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                        <tbody>
                          <Row label="Product"        value={d.product_name} />
                          <Row label="Unit Price"     value={`${d.product_price.toLocaleString()} ks`} />
                          <Row label="Qty Defective"  value={d.qty} />
                          <Row label="Estimated Loss" value={`${(d.qty * d.product_price).toLocaleString()} ks`} bold />
                          <Row label="Date"           value={fmt(d.created_at)} />
                          {d.reason    && <Row label="Reason"     value={d.reason} />}
                          {d.return_id && <Row label="Return Ref" value={`#${d.return_id.slice(0, 8).toUpperCase()}`} />}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* By-product sidebar */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
              By Product
            </div>
            <div style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius)", overflow: "hidden", boxShadow: "var(--shadow-xs)",
            }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ background: "var(--surface-3)" }}>
                    <th style={th}>Product</th>
                    <th style={{ ...th, textAlign: "center" }}>Units</th>
                    <th style={{ ...th, textAlign: "right" }}>Loss</th>
                  </tr>
                </thead>
                <tbody>
                  {productSummary.map((p, i) => (
                    <tr key={p.name} style={{
                      background: i % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                      borderTop: "1px solid var(--border-2)",
                    }}>
                      <td style={td}>{p.name}</td>
                      <td style={{ ...td, textAlign: "center", fontWeight: 700, color: "var(--danger)" }}>{p.qty}</td>
                      <td style={{ ...td, textAlign: "right", color: "var(--text-muted)" }}>{p.value.toLocaleString()} ks</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: "2px solid var(--border)", background: "var(--surface-3)" }}>
                    <td style={{ ...td, fontWeight: 700, color: "var(--text)" }}>Total</td>
                    <td style={{ ...td, textAlign: "center", fontWeight: 700, color: "var(--danger)" }}>{totalQty}</td>
                    <td style={{ ...td, textAlign: "right", fontWeight: 700, color: "var(--text)" }}>{totalValue.toLocaleString()} ks</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }) {
  return (
    <tr style={{ borderTop: "1px solid var(--border-2)" }}>
      <td style={{ padding: "5px 0", color: "var(--text-muted)", width: "38%", fontSize: 11 }}>{label}</td>
      <td style={{ padding: "5px 0", fontWeight: bold ? 700 : 400, color: "var(--text)" }}>{value}</td>
    </tr>
  );
}

const th = { padding: "9px 14px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em" };
const td = { padding: "9px 14px" };
