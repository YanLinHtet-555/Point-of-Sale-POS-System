import { useEffect, useState } from "react";
import Barcode from "react-barcode";
import { getSales, getBranches } from "../api";

const PERIODS = [
  { key: "all",   label: "All Time" },
  { key: "month", label: "This Month" },
  { key: "week",  label: "This Week" },
  { key: "year",  label: "This Year" },
];

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Sales() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [orders, setOrders]               = useState([]);
  const [loading, setLoading]             = useState(true);
  const [expanded, setExpanded]           = useState(null);
  const [period, setPeriod]               = useState("all");
  const [drillMonth, setDrillMonth]       = useState(null);
  const [branches, setBranches]           = useState([]);
  const [branchFilter, setBranchFilter]   = useState("");

  const load = (p, bId) => {
    setLoading(true); setExpanded(null); setDrillMonth(null);
    getSales(p, bId || undefined).then(setOrders).finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { load(period, branchFilter); }, [period, branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) => setExpanded(prev => prev === id ? null : id);

  const fmt = (iso) => new Date(iso).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const byMonth = () => {
    const map = {};
    orders.forEach(o => {
      const m = new Date(o.created_at).getMonth() + 1;
      if (!map[m]) map[m] = [];
      map[m].push(o);
    });
    return map;
  };

  const visibleOrders = period === "year" && drillMonth !== null
    ? orders.filter(o => new Date(o.created_at).getMonth() + 1 === drillMonth)
    : period !== "year" ? orders : null;

  const summaryOrders = visibleOrders ?? orders;
  const totalAmount   = summaryOrders.reduce((s, o) => s + o.total_amount, 0);
  const totalItems    = summaryOrders.reduce((s, o) => o.items.reduce((a, i) => a + i.qty, 0) + s, 0);

  const selectedBranchName = branches.find(b => b.id === branchFilter)?.name;

  return (
    <div className="page-enter" style={{ maxWidth: 860 }}>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "var(--text)" }}>Sales History</h2>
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
          <button onClick={() => load(period, branchFilter)} style={{
            background: "var(--primary)", color: "#fff",
            borderRadius: "var(--radius-sm)", padding: "6px 16px",
          }}>Refresh</button>
        </div>
      </div>

      {/* Period tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 20 }}>
        {PERIODS.map(p => (
          <button key={p.key} onClick={() => setPeriod(p.key)} style={{
            background: period === p.key ? "var(--primary)" : "var(--surface)",
            color: period === p.key ? "#fff" : "var(--text-muted)",
            border: `1px solid ${period === p.key ? "var(--primary)" : "var(--border)"}`,
            borderRadius: "var(--radius-sm)", padding: "6px 16px", fontSize: 12, fontWeight: 500,
          }}>{p.label}</button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</p>
      ) : period === "year" && drillMonth === null ? (
        <YearOverview ordersByMonth={byMonth()} year={new Date().getFullYear()} onSelectMonth={setDrillMonth} />
      ) : (
        <>
          {period === "year" && drillMonth !== null && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <button onClick={() => setDrillMonth(null)} style={{
                background: "var(--primary-light)", color: "var(--primary)",
                border: "1px solid #bfdbfe",
                borderRadius: "var(--radius-sm)", padding: "5px 12px", fontSize: 12, fontWeight: 500,
              }}>← {new Date().getFullYear()}</button>
              <span style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>
                {MONTH_NAMES[drillMonth - 1]} {new Date().getFullYear()}
              </span>
            </div>
          )}

          {(visibleOrders ?? []).length > 0 && (
            <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 18 }}>
              {[
                { label: "Orders",     value: (visibleOrders ?? []).length, accent: "var(--primary)" },
                { label: "Items Sold", value: totalItems,                   accent: "#0891b2" },
                { label: "Revenue",    value: totalAmount.toLocaleString() + " ks", accent: "var(--success)" },
              ].map(stat => (
                <div key={stat.label} className="stat-card" style={{ "--card-accent": stat.accent }}>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>{stat.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: "var(--text)" }}>{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          {(visibleOrders ?? []).length === 0 ? (
            <div style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius)", padding: 48,
              textAlign: "center", color: "var(--text-muted)", fontSize: 13,
            }}>No sales found for this period.</div>
          ) : (
            <div className="anim-list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {(visibleOrders ?? []).map(order => (
                <OrderRow key={order.id} order={order} expanded={expanded === order.id} onToggle={() => toggle(order.id)} fmt={fmt} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function YearOverview({ ordersByMonth, year, onSelectMonth }) {
  const allMonths = Array.from({ length: 12 }, (_, i) => i + 1);
  const hasAny    = allMonths.some(m => ordersByMonth[m]);

  if (!hasAny) {
    return (
      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius)",
        padding: 48, textAlign: "center", color: "var(--text-muted)", fontSize: 13,
      }}>No sales in {year}.</div>
    );
  }

  const yearOrders  = Object.values(ordersByMonth).flat();
  const yearRevenue = yearOrders.reduce((s, o) => s + o.total_amount, 0);
  const yearItems   = yearOrders.reduce((s, o) => o.items.reduce((a, i) => a + i.qty, 0) + s, 0);

  return (
    <>
      <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 20 }}>
        {[
          { label: `${year} Orders`,     value: yearOrders.length,                          accent: "var(--primary)" },
          { label: `${year} Items Sold`, value: yearItems,                                  accent: "#0891b2" },
          { label: `${year} Revenue`,    value: yearRevenue.toLocaleString() + " ks",       accent: "var(--success)" },
        ].map(stat => (
          <div key={stat.label} className="stat-card" style={{ "--card-accent": stat.accent }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" }}>{stat.label}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: "var(--text)" }}>{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 10 }}>
        {allMonths.map(m => {
          const mos     = ordersByMonth[m] || [];
          const revenue = mos.reduce((s, o) => s + o.total_amount, 0);
          const empty   = mos.length === 0;
          return (
            <div
              key={m}
              onClick={() => !empty && onSelectMonth(m)}
              className={empty ? "" : "card-lift"}
              style={{
                background: "var(--surface)", borderRadius: "var(--radius)",
                padding: "15px 17px", boxShadow: "var(--shadow-xs)",
                border: "1px solid var(--border)",
                cursor: empty ? "default" : "pointer",
                opacity: empty ? 0.4 : 1,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: "var(--text)" }}>{MONTH_NAMES[m - 1]}</div>
              {empty ? (
                <div style={{ fontSize: 11, color: "var(--text-light)" }}>No sales</div>
              ) : (
                <>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 3 }}>
                    {mos.length} order{mos.length !== 1 ? "s" : ""}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>
                    {revenue.toLocaleString()} ks
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function OrderRow({ order, expanded, onToggle, fmt }) {
  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border)",
      borderRadius: "var(--radius)", overflow: "hidden",
      boxShadow: expanded ? "var(--shadow-sm)" : "var(--shadow-xs)",
    }}>
      <div onClick={onToggle} style={{
        display: "grid", gridTemplateColumns: "1fr 140px 130px 60px",
        alignItems: "center", padding: "12px 18px",
        cursor: "pointer", gap: 12, userSelect: "none",
        background: expanded ? "var(--primary-light)" : "var(--surface)",
      }}>
        <div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{fmt(order.created_at)}</div>
          <div style={{ fontSize: 11, color: "var(--text-light)", fontFamily: "monospace", marginTop: 1 }}>
            #{order.receipt_code || order.id.slice(0, 8)}
          </div>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
          {order.items.length} item{order.items.length !== 1 ? "s" : ""}
        </div>
        <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text)" }}>
          {order.total_amount.toLocaleString()} ks
        </div>
        <div style={{ textAlign: "right", color: "var(--text-light)", fontSize: 14 }}>
          {expanded ? "▲" : "▼"}
        </div>
      </div>

      {expanded && (
        <div style={{ borderTop: "1px solid var(--border)", background: "var(--surface-2)", padding: "14px 18px" }}>
          <div style={{ display: "flex", gap: 28, alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ color: "var(--text-muted)" }}>
                    <th style={{ textAlign: "left", paddingBottom: 6, fontWeight: 600 }}>Product</th>
                    <th style={{ textAlign: "center", paddingBottom: 6, fontWeight: 600 }}>Qty</th>
                    <th style={{ textAlign: "right", paddingBottom: 6, fontWeight: 600 }}>Unit Price</th>
                    <th style={{ textAlign: "right", paddingBottom: 6, fontWeight: 600 }}>Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, i) => (
                    <tr key={i} style={{ borderTop: "1px solid var(--border-2)" }}>
                      <td style={{ padding: "5px 0", color: "var(--text)" }}>{item.product_name}</td>
                      <td style={{ textAlign: "center", color: "var(--text-2)" }}>{item.qty}</td>
                      <td style={{ textAlign: "right", color: "var(--text-muted)" }}>{item.price.toLocaleString()} ks</td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: "var(--text)" }}>{(item.price * item.qty).toLocaleString()} ks</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: "2px solid var(--border)" }}>
                    <td colSpan={3} style={{ padding: "7px 0", fontWeight: 600, textAlign: "right", paddingRight: 14, color: "var(--text-2)" }}>Total</td>
                    <td style={{ textAlign: "right", fontWeight: 700, fontSize: 14, color: "var(--text)" }}>{order.total_amount.toLocaleString()} ks</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {order.receipt_code && (
              <div style={{
                textAlign: "center", borderLeft: "1px solid var(--border)",
                paddingLeft: 22, minWidth: 130,
              }}>
                <div style={{ fontSize: 10, color: "var(--text-light)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.06em" }}>Receipt</div>
                <Barcode
                  value={order.receipt_code}
                  format="CODE128"
                  width={1.5} height={40} fontSize={10} margin={0}
                  background="var(--surface-2)" displayValue={false}
                />
                <div style={{ fontSize: 11, fontFamily: "monospace", letterSpacing: 1.5, color: "var(--text-2)", marginTop: 4, fontWeight: 600 }}>
                  {order.receipt_code}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
