import { useState, useRef, useEffect } from "react";
import { lookupReturn, processReturn, getReturns, getBranches } from "../api";

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Returns() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [scanInput, setScanInput]     = useState("");
  const [order, setOrder]             = useState(null);
  const [selected, setSelected]       = useState({});
  const [loading, setLoading]         = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [done, setDone]               = useState(null);
  const [note, setNote]               = useState("");

  const [records, setRecords]               = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [expanded, setExpanded]             = useState(null);
  const [branches, setBranches]             = useState([]);
  const [branchFilter, setBranchFilter]     = useState("");

  const scanRef = useRef(null);

  const loadRecords = (bId) => {
    setRecordsLoading(true);
    getReturns(bId || undefined).then(setRecords).finally(() => setRecordsLoading(false));
  };

  useEffect(() => {
    scanRef.current?.focus();
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { loadRecords(branchFilter); }, [branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmt = (iso) => new Date(iso).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const handleScan = async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const val = scanInput.trim();
    setScanInput("");
    if (!val) return;
    setLookupError(""); setOrder(null); setSelected({}); setDone(null);
    setLoading(true);
    try {
      const data = await lookupReturn(val);
      setOrder(data);
      const init = {};
      data.items.forEach(item => {
        if (item.returnable_qty > 0)
          init[item.order_item_id] = { inventory_qty: item.returnable_qty, defect_qty: 0 };
      });
      setSelected(init);
    } catch (err) {
      setLookupError(err.response?.status === 404
        ? "Order not found. Check the barcode and try again."
        : "Lookup failed. Try again.");
    } finally { setLoading(false); }
  };

  const toggleItem = (id, returnableQty) => {
    setSelected(prev => {
      if (id in prev) { const n = { ...prev }; delete n[id]; return n; }
      return { ...prev, [id]: { inventory_qty: returnableQty, defect_qty: 0 } };
    });
  };

  const clamp     = (val, max) => Math.max(0, Math.min(parseInt(val) || 0, max));
  const setInvQty = (id, val, max) => setSelected(prev => ({ ...prev, [id]: { ...prev[id], inventory_qty: clamp(val, max) } }));
  const setDefQty = (id, val, max) => setSelected(prev => ({ ...prev, [id]: { ...prev[id], defect_qty: clamp(val, max) } }));

  const handleSubmit = async () => {
    const items = Object.entries(selected)
      .filter(([, v]) => v.inventory_qty + v.defect_qty > 0)
      .map(([order_item_id, { inventory_qty, defect_qty }]) => ({ order_item_id, inventory_qty, defect_qty }));
    if (items.length === 0) return;
    setSubmitError("");
    setLoading(true);
    try {
      const result = await processReturn({ order_id: order.id, items, note: note || undefined });
      setDone(result);
      setOrder(null); setSelected({}); setNote("");
      loadRecords(branchFilter);
    } catch (err) {
      setSubmitError(err.response?.data?.detail || "Return failed. Try again.");
    } finally { setLoading(false); }
  };

  const reset = () => {
    setDone(null); setOrder(null); setSelected({});
    setLookupError(""); setSubmitError(""); setNote("");
    setTimeout(() => scanRef.current?.focus(), 50);
  };

  const activeItems       = Object.entries(selected).filter(([, v]) => v.inventory_qty + v.defect_qty > 0);
  const totalInventoryQty = activeItems.reduce((s, [, v]) => s + v.inventory_qty, 0);
  const totalDefectQty    = activeItems.reduce((s, [, v]) => s + v.defect_qty, 0);
  const refundTotal = order
    ? order.items
        .filter(i => i.order_item_id in selected)
        .reduce((s, i) => {
          const v = selected[i.order_item_id];
          return s + i.price * ((v?.inventory_qty ?? 0) + (v?.defect_qty ?? 0));
        }, 0)
    : 0;

  if (done) {
    return (
      <div className="page-enter" style={{ maxWidth: 860, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, alignItems: "start" }}>
        <div style={{
          background: "var(--surface)", borderRadius: "var(--radius-lg)",
          padding: 32, boxShadow: "var(--shadow-md)",
          border: "1px solid var(--border)", textAlign: "center",
        }}>
          <div style={{
            display: "inline-block", background: "var(--success-bg)", color: "var(--success)",
            borderRadius: "50%", width: 52, height: 52, lineHeight: "52px",
            fontSize: 22, fontWeight: 700, marginBottom: 14,
          }}>✓</div>
          <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 700, color: "var(--text)" }}>Return Processed</h2>
          <p style={{ color: "var(--text-muted)", fontSize: 12 }}>Return #{done.id.slice(0, 8).toUpperCase()}</p>
          <div style={{
            background: "var(--success-bg)", borderRadius: "var(--radius)",
            padding: "18px 22px", margin: "18px 0",
            border: "1px solid #bbf7d0",
          }}>
            <div style={{ fontSize: 11, color: "var(--success)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>Refund Amount</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "var(--success)" }}>{done.total_refund.toLocaleString()} ks</div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              {done.items_count} product{done.items_count !== 1 ? "s" : ""} processed
            </div>
          </div>
          <button onClick={reset} style={{ background: "var(--primary)", color: "#fff", width: "100%", padding: "10px 0", fontSize: 13, fontWeight: 600 }}>
            New Return
          </button>
        </div>
        <ReturnRecords
          records={records} loading={recordsLoading}
          expanded={expanded} setExpanded={setExpanded}
          fmt={fmt} onRefresh={() => loadRecords(branchFilter)}
          branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter} isAdmin={isAdmin}
        />
      </div>
    );
  }

  return (
    <div className="page-enter" style={{ maxWidth: 900 }}>
      <h2 style={{ marginBottom: 20, fontSize: 20, fontWeight: 600, color: "var(--text)" }}>Returns</h2>

      <div style={{ display: "grid", gridTemplateColumns: order ? "1fr" : "1fr 340px", gap: 20, alignItems: "start" }}>

        <div>
          {/* Scanner */}
          <div style={{
            background: "var(--surface)", borderRadius: "var(--radius)",
            padding: "10px 14px", marginBottom: 14,
            boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
            display: "flex", alignItems: "center", gap: 12,
          }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", whiteSpace: "nowrap", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Receipt Barcode
            </span>
            <div style={{ flex: 1 }}>
              <input ref={scanRef} type="text"
                placeholder="Scan 12-digit barcode and press Enter"
                value={scanInput} onChange={e => setScanInput(e.target.value)}
                onKeyDown={handleScan} disabled={loading}
                style={{ borderColor: "var(--primary)", fontSize: 13 }} />
            </div>
            {loading && <span style={{ color: "var(--text-muted)", fontSize: 12 }}>Looking up…</span>}
          </div>

          {lookupError && <ErrorBox>{lookupError}</ErrorBox>}

          {order ? (
            <>
              {/* Order header */}
              <div style={{
                background: "var(--surface)", borderRadius: "var(--radius)",
                padding: "12px 18px", marginBottom: 12,
                boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
                display: "flex", justifyContent: "space-between", alignItems: "center",
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>Order #{order.id.slice(0, 8).toUpperCase()}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{fmt(order.created_at)}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Original Total</div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "var(--text)" }}>{order.total_amount.toLocaleString()} ks</div>
                </div>
              </div>

              {/* Legend */}
              <div style={{ display: "flex", gap: 18, marginBottom: 8, paddingLeft: 2 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--primary)", display: "inline-block" }}></span>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Inventory — stock restored</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--danger)", display: "inline-block" }}></span>
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Defect — stock not restored</span>
                </div>
              </div>

              {/* Items */}
              <div style={{
                background: "var(--surface)", borderRadius: "var(--radius)",
                overflow: "hidden", boxShadow: "var(--shadow-xs)",
                border: "1px solid var(--border)", marginBottom: 12,
              }}>
                <div style={{
                  display: "grid", gridTemplateColumns: "auto 1fr 110px 110px 80px",
                  gap: 10, padding: "9px 18px", borderBottom: "1px solid var(--border)",
                  fontSize: 11, fontWeight: 600, color: "var(--text-muted)",
                  background: "var(--surface-3)", textTransform: "uppercase", letterSpacing: "0.05em",
                }}>
                  <div></div>
                  <div>Product</div>
                  <div style={{ textAlign: "center", color: "var(--primary)" }}>Inventory</div>
                  <div style={{ textAlign: "center", color: "var(--danger)" }}>Defect</div>
                  <div style={{ textAlign: "right" }}>Refund</div>
                </div>

                {order.items.map(item => {
                  const sel        = selected[item.order_item_id];
                  const isSelected = !!sel;
                  const noMore     = item.returnable_qty === 0;
                  const totalSel   = sel ? sel.inventory_qty + sel.defect_qty : 0;
                  const overLimit  = totalSel > item.returnable_qty;

                  return (
                    <div key={item.order_item_id} style={{
                      borderBottom: "1px solid var(--border-2)",
                      opacity: noMore ? 0.4 : 1,
                      background: overLimit ? "var(--danger-bg)" : "transparent",
                    }}>
                      <div style={{
                        display: "grid", gridTemplateColumns: "auto 1fr 110px 110px 80px",
                        gap: 10, padding: "11px 18px", alignItems: "center",
                      }}>
                        <input type="checkbox" checked={isSelected} disabled={noMore}
                          onChange={() => toggleItem(item.order_item_id, item.returnable_qty)}
                          style={{ width: 15, height: 15, accentColor: "var(--primary)", cursor: noMore ? "not-allowed" : "pointer" }} />

                        <div>
                          <div style={{ fontWeight: 500, fontSize: 13, color: "var(--text)" }}>{item.product_name}</div>
                          <div style={{ fontSize: 11, color: "var(--text-light)", marginTop: 1 }}>
                            {item.price.toLocaleString()} ks · Bought: {item.qty}
                            {item.returned_qty > 0 && <span style={{ color: "var(--warning)" }}> · Returned: {item.returned_qty}</span>}
                            {noMore && <span style={{ color: "var(--danger)" }}> · Fully returned</span>}
                          </div>
                          {isSelected && overLimit && (
                            <div style={{ fontSize: 11, marginTop: 2, color: "var(--danger)", fontWeight: 600 }}>
                              {totalSel} selected — max {item.returnable_qty}
                            </div>
                          )}
                        </div>

                        <div style={{ textAlign: "center" }}>
                          {isSelected ? (
                            <input type="number" min={0} max={item.returnable_qty}
                              value={sel.inventory_qty}
                              onChange={e => setInvQty(item.order_item_id, e.target.value, item.returnable_qty)}
                              style={{ width: 64, textAlign: "center", fontSize: 13, borderColor: "var(--primary)" }} />
                          ) : (
                            <span style={{ color: "var(--border)", fontSize: 13 }}>—</span>
                          )}
                        </div>

                        <div style={{ textAlign: "center" }}>
                          {isSelected ? (
                            <input type="number" min={0} max={item.returnable_qty}
                              value={sel.defect_qty}
                              onChange={e => setDefQty(item.order_item_id, e.target.value, item.returnable_qty)}
                              style={{ width: 64, textAlign: "center", fontSize: 13, borderColor: "var(--danger)" }} />
                          ) : (
                            <span style={{ color: "var(--border)", fontSize: 13 }}>—</span>
                          )}
                        </div>

                        <div style={{ textAlign: "right", fontWeight: 600, fontSize: 12,
                          color: isSelected && totalSel > 0 ? "var(--text)" : "var(--border)" }}>
                          {isSelected && totalSel > 0 ? `${(item.price * totalSel).toLocaleString()} ks` : "—"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Note */}
              <div style={{
                background: "var(--surface)", borderRadius: "var(--radius)",
                padding: "12px 18px", marginBottom: 12,
                boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
              }}>
                <label style={{ fontSize: 11, fontWeight: 600, display: "block", marginBottom: 6, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Return Reason <span style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0, color: "var(--text-light)" }}>(optional)</span>
                </label>
                <input type="text" placeholder="e.g. damaged, wrong item"
                  value={note} onChange={e => setNote(e.target.value)} style={{ fontSize: 13 }} />
              </div>

              {submitError && <ErrorBox>{submitError}</ErrorBox>}

              {/* Footer */}
              <div style={{
                background: "var(--surface)", borderRadius: "var(--radius)",
                padding: "12px 18px", boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
                display: "flex", alignItems: "center", justifyContent: "space-between",
              }}>
                <div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4, display: "flex", gap: 14 }}>
                    {totalInventoryQty > 0 && <span style={{ color: "var(--primary)", fontWeight: 600 }}>{totalInventoryQty} to inventory</span>}
                    {totalDefectQty    > 0 && <span style={{ color: "var(--danger)",  fontWeight: 600 }}>{totalDefectQty} defect{totalDefectQty !== 1 ? "s" : ""}</span>}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "var(--success)" }}>
                    Refund: {refundTotal.toLocaleString()} ks
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={reset} style={{ background: "var(--surface-3)", color: "var(--text-2)", padding: "9px 18px" }}>Cancel</button>
                  <button onClick={handleSubmit}
                    disabled={activeItems.length === 0 || loading}
                    style={{ background: "var(--success)", color: "#fff", padding: "9px 22px", fontSize: 13, fontWeight: 600 }}>
                    {loading ? "Processing…" : `Confirm Return — ${refundTotal.toLocaleString()} ks`}
                  </button>
                </div>
              </div>
            </>
          ) : (
            !lookupError && !loading && (
              <div style={{
                background: "var(--surface)", border: "1px dashed var(--border)",
                borderRadius: "var(--radius-lg)", padding: 48,
                textAlign: "center", color: "var(--text-light)",
              }}>
                <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--text-muted)" }}>No order loaded</div>
                <div style={{ fontSize: 12 }}>Scan the 12-digit receipt barcode and press Enter</div>
              </div>
            )
          )}
        </div>

        {/* Right: records */}
        {!order && (
          <ReturnRecords
            records={records} loading={recordsLoading}
            expanded={expanded} setExpanded={setExpanded}
            fmt={fmt} onRefresh={() => loadRecords(branchFilter)}
            branches={branches} branchFilter={branchFilter} setBranchFilter={setBranchFilter} isAdmin={isAdmin}
          />
        )}
      </div>
    </div>
  );
}

function ErrorBox({ children }) {
  return (
    <div style={{
      background: "var(--danger-bg)", border: "1px solid #fecaca",
      borderRadius: "var(--radius-sm)", padding: "10px 14px", marginBottom: 12,
      color: "var(--danger)", fontSize: 12,
    }}>{children}</div>
  );
}

function ReturnRecords({ records, loading, expanded, setExpanded, fmt, onRefresh, branches, branchFilter, setBranchFilter, isAdmin }) {
  const totalRefund = records.reduce((s, r) => s + r.total_refund, 0);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>Return Records</span>
        <button onClick={onRefresh} style={{
          background: "transparent", color: "var(--primary)",
          border: "1px solid var(--primary)",
          borderRadius: "var(--radius-sm)", padding: "4px 10px", fontSize: 11, fontWeight: 500,
        }}>Refresh</button>
      </div>

      {/* Branch filter — admin only */}
      {isAdmin && branches.length > 0 && (
        <select
          value={branchFilter}
          onChange={e => setBranchFilter(e.target.value)}
          style={{ width: "100%", marginBottom: 10 }}
        >
          <option value="">All Branches</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}

      {records.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
          <MiniCard label="Total Returns"  value={records.length} />
          <MiniCard label="Total Refunded" value={`${totalRefund.toLocaleString()} ks`} valueColor="var(--danger)" />
        </div>
      )}

      {loading ? (
        <p style={{ color: "var(--text-muted)", fontSize: 12 }}>Loading…</p>
      ) : records.length === 0 ? (
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)",
          padding: 28, textAlign: "center", color: "var(--text-light)", fontSize: 12,
        }}>No returns yet.</div>
      ) : (
        <div className="anim-list" style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 560, overflowY: "auto" }}>
          {records.map(ret => (
            <div key={ret.id} style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius)", overflow: "hidden",
            }}>
              <div
                onClick={() => setExpanded(prev => prev === ret.id ? null : ret.id)}
                style={{
                  padding: "10px 14px", cursor: "pointer", userSelect: "none",
                  background: expanded === ret.id ? "var(--danger-bg)" : "var(--surface)",
                  display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span className="badge" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Return</span>
                    <span style={{ fontSize: 12, fontFamily: "monospace", color: "var(--text-2)", fontWeight: 600 }}>
                      #{ret.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                    {fmt(ret.created_at)}
                    {ret.order_receipt_code && <span style={{ color: "var(--text-light)", marginLeft: 8 }}>· {ret.order_receipt_code}</span>}
                  </div>
                  {ret.note && <div style={{ fontSize: 11, color: "var(--text-light)", marginTop: 2, fontStyle: "italic" }}>"{ret.note}"</div>}
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: "var(--danger)" }}>-{ret.total_refund.toLocaleString()} ks</div>
                  <div style={{ fontSize: 10, color: "var(--text-light)", marginTop: 2 }}>{expanded === ret.id ? "▲" : "▼"}</div>
                </div>
              </div>

              {expanded === ret.id && (
                <div style={{ borderTop: "1px solid var(--border)", background: "var(--surface-2)", padding: "10px 14px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ color: "var(--text-muted)" }}>
                        <th style={{ textAlign: "left", paddingBottom: 4, fontWeight: 600 }}>Product</th>
                        <th style={{ textAlign: "center", paddingBottom: 4, fontWeight: 600 }}>Qty</th>
                        <th style={{ textAlign: "center", paddingBottom: 4, fontWeight: 600 }}>Type</th>
                        <th style={{ textAlign: "right", paddingBottom: 4, fontWeight: 600 }}>Refund</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ret.items.map((item, i) => (
                        <tr key={i} style={{ borderTop: "1px solid var(--border-2)" }}>
                          <td style={{ padding: "4px 0", color: "var(--text)" }}>{item.product_name}</td>
                          <td style={{ textAlign: "center", color: "var(--text-2)" }}>{item.qty}</td>
                          <td style={{ textAlign: "center" }}>
                            {item.disposition === "defect"
                              ? <span style={{ color: "var(--danger)", fontWeight: 600 }}>Defect</span>
                              : <span style={{ color: "var(--primary)", fontWeight: 600 }}>Inventory</span>}
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600, color: "var(--danger)" }}>
                            -{(item.price * item.qty).toLocaleString()} ks
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ borderTop: "2px solid var(--border)" }}>
                        <td colSpan={3} style={{ padding: "6px 0", fontWeight: 600, textAlign: "right", paddingRight: 10, color: "var(--text-2)" }}>Total</td>
                        <td style={{ textAlign: "right", fontWeight: 700, color: "var(--danger)", fontSize: 13 }}>
                          -{ret.total_refund.toLocaleString()} ks
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniCard({ label, value, valueColor = "var(--text)" }) {
  return (
    <div style={{
      background: "var(--surface)", borderRadius: "var(--radius-sm)",
      padding: "10px 14px", boxShadow: "var(--shadow-xs)", border: "1px solid var(--border)",
    }}>
      <div style={{ fontSize: 10, color: "var(--text-muted)", marginBottom: 3, textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: valueColor }}>{value}</div>
    </div>
  );
}
