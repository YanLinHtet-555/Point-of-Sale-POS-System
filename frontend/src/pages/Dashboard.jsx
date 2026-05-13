import { useEffect, useState } from "react";
import { getDashboard, getDashboardCharts, getBranches } from "../api";
import {
  BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, Legend, ReferenceLine,
} from "recharts";

const CHART_TABS = ["Weekly", "Monthly", "30 Days", "Yearly"];

function getUser() {
  try { return JSON.parse(sessionStorage.getItem("user") || "{}"); }
  catch { return {}; }
}

export default function Dashboard() {
  const user    = getUser();
  const isAdmin = user.role === "admin";

  const [data, setData]               = useState(null);
  const [charts, setCharts]           = useState(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [chartTab, setChartTab]       = useState(0);
  const [branches, setBranches]       = useState([]);
  const [branchFilter, setBranchFilter] = useState("");

  const load = (bId) => {
    setLoading(true);
    Promise.all([getDashboard(bId || undefined), getDashboardCharts(bId || undefined)])
      .then(([d, c]) => { setData(d); setCharts(c); })
      .catch(() => setError("Failed to load dashboard"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isAdmin) getBranches().then(setBranches);
  }, []);

  useEffect(() => { load(branchFilter); }, [branchFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <p style={{ color: "var(--text-muted)", padding: 4 }}>Loading…</p>;
  if (error)   return <p style={{ color: "var(--danger)",    padding: 4 }}>{error}</p>;

  const fmt    = (v) => Number(v).toLocaleString();
  const fmtKs  = (v) => `${fmt(v)} ks`;
  const fmtY   = (v) => v >= 1_000_000 ? `${(v/1_000_000).toFixed(1)}M` : v >= 1000 ? `${(v/1000).toFixed(0)}K` : String(v);
  const fmtTip = (v) => `${Number(v).toLocaleString()} ks`;

  const currentMonth = charts.monthly[new Date().getMonth()];
  const prevMonth    = charts.monthly[new Date().getMonth() - 1];
  const monthTrend   = prevMonth?.revenue > 0
    ? (((currentMonth.revenue - prevMonth.revenue) / prevMonth.revenue) * 100).toFixed(1)
    : null;

  const chartData   = [charts.weekly, charts.monthly, charts.daily, charts.yearly][chartTab];
  const hasCostData = chartData.some(d => d.cost > 0);

  const grossProfit = data.est_profit;
  const netProfit   = grossProfit - data.year_returns_refund;
  const margin      = data.year_sales > 0
    ? ((netProfit / data.year_sales) * 100).toFixed(1)
    : null;

  const selectedBranchName = branches.find(b => b.id === branchFilter)?.name;

  return (
    <div className="page-enter" style={{ maxWidth: 1020 }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "var(--text)" }}>Dashboard</h2>
          {selectedBranchName && (
            <div style={{ fontSize: 12, color: "var(--primary)", fontWeight: 500, marginTop: 2 }}>
              {selectedBranchName}
            </div>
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
          <button
            onClick={() => load(branchFilter)}
            style={{ background: "var(--primary)", color: "#fff", border: "none", borderRadius: "var(--radius-sm)", padding: "6px 16px", cursor: "pointer", fontSize: 13, fontWeight: 500 }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* ── Row 1: Sales by period ── */}
      <SectionLabel>Sales</SectionLabel>
      <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 14 }}>
        <StatCard label="Today"      value={fmtKs(data.today_sales)}  sub={`${data.today_orders} order${data.today_orders !== 1 ? "s" : ""}`}  accent="var(--primary)" />
        <StatCard label="This Week"  value={fmtKs(data.week_sales)}   sub={`${data.week_orders} orders`}  accent="#0891b2" />
        <StatCard
          label={new Date().toLocaleString("en-GB", { month: "long" })}
          value={fmtKs(data.month_sales)}
          sub={`${data.month_orders} orders${monthTrend !== null ? `  ·  ${monthTrend > 0 ? "+" : ""}${monthTrend}%` : ""}`}
          subColor={monthTrend === null ? "var(--text-muted)" : parseFloat(monthTrend) >= 0 ? "var(--success)" : "var(--danger)"}
          accent="#7c3aed"
        />
        <StatCard label={`${new Date().getFullYear()}`} value={fmtKs(data.year_sales)} sub={`${data.year_orders} orders`} accent="var(--success)" />
      </div>

      {/* ── Row 2: Returns / Defects / P&L ── */}
      <SectionLabel>Returns, Defects & P&L</SectionLabel>
      <div className="anim-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1.5fr", gap: 14, marginBottom: 22 }}>

        {/* Returns */}
        <div className="stat-card" style={{ "--card-accent": "#f59e0b" }}>
          <div style={labelStyle}>Returns (this year)</div>
          <div style={valueStyle}>{fmtKs(data.year_returns_refund)}</div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            {data.year_returns_count} return{data.year_returns_count !== 1 ? "s" : ""}
            <span style={{ marginLeft: 8, color: "var(--text-light)" }}>
              · month: {fmtKs(data.month_returns_refund)} ({data.month_returns_count})
            </span>
          </div>
        </div>

        {/* Defects */}
        <div className="stat-card" style={{ "--card-accent": "var(--danger)" }}>
          <div style={labelStyle}>Defects (all-time)</div>
          <div style={{ ...valueStyle, color: data.defects_loss > 0 ? "var(--danger)" : "var(--text)" }}>
            −{fmtKs(data.defects_loss)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            {data.defects_qty} unit{data.defects_qty !== 1 ? "s" : ""} defective
            <span style={{ marginLeft: 8, color: "var(--text-light)" }}>· {data.defects_count} record{data.defects_count !== 1 ? "s" : ""}</span>
          </div>
        </div>

        {/* P&L Breakdown */}
        <div className="stat-card" style={{ "--card-accent": netProfit >= 0 ? "var(--success)" : "var(--danger)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <div style={labelStyle}>P&amp;L — This Year</div>
            {margin !== null && (
              <span style={{
                fontSize: 11, fontWeight: 700, padding: "2px 8px",
                borderRadius: 99,
                background: netProfit >= 0 ? "#dcfce7" : "#fee2e2",
                color: netProfit >= 0 ? "var(--success)" : "var(--danger)",
              }}>
                {netProfit >= 0 ? "+" : ""}{margin}% margin
              </span>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12 }}>
            <PLRow label="Revenue"      value={data.year_sales}             fmtKs={fmtKs} />
            <PLRow label="Cost of Goods" value={data.year_cost}             fmtKs={fmtKs} minus />
            <div style={{ borderTop: "1px solid var(--border-2)", margin: "2px 0" }} />
            <PLRow label="Gross Profit" value={grossProfit}                 fmtKs={fmtKs} colored bold />
            <PLRow label="Returns"      value={data.year_returns_refund}    fmtKs={fmtKs} minus />
            <div style={{ borderTop: "1px solid var(--border-2)", margin: "2px 0" }} />
            <PLRow label="Net Profit"   value={netProfit}                   fmtKs={fmtKs} colored bold big />
          </div>
        </div>
      </div>

      {/* ── Chart ── */}
      <div style={{
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)", padding: "20px 24px",
        marginBottom: 20, boxShadow: "var(--shadow-xs)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>
            Sales Report{selectedBranchName ? ` — ${selectedBranchName}` : ""}
          </span>
          <div style={{ display: "flex", gap: 4 }}>
            {CHART_TABS.map((t, i) => (
              <button key={t} onClick={() => setChartTab(i)} style={{
                background: chartTab === i ? "var(--primary)" : "var(--surface-3)",
                color: chartTab === i ? "#fff" : "var(--text-muted)",
                border: chartTab === i ? "none" : "1px solid var(--border)",
                borderRadius: "var(--radius-sm)", padding: "4px 12px", fontSize: 12, fontWeight: 500, cursor: "pointer",
              }}>{t}</button>
            ))}
          </div>
        </div>

        <ChartSummary tab={chartTab} data={charts} currentYear={new Date().getFullYear()} />

        {chartTab === 2 ? (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-2)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--text-light)" }} axisLine={false} tickLine={false}
                interval={Math.floor(chartData.length / 7)} />
              <YAxis tickFormatter={fmtY} tick={{ fontSize: 11, fill: "var(--text-light)" }} axisLine={false} tickLine={false} width={44} />
              <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="3 3" />
              <Tooltip
                formatter={(value, name) => [fmtTip(value), name]}
                labelStyle={{ fontWeight: 600, color: "var(--text)", fontSize: 12 }}
                contentStyle={{ fontSize: 12, borderRadius: 6, border: "1px solid var(--border)", boxShadow: "var(--shadow-md)" }}
              />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
              {hasCostData && <Line type="monotone" dataKey="cost"    name="Cost"    stroke="#f59e0b" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />}
              {hasCostData && <Line type="monotone" dataKey="profit"  name="Profit"  stroke="#10b981" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} strokeDasharray="5 3" />}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-2)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--text-light)" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={fmtY} tick={{ fontSize: 11, fill: "var(--text-light)" }} axisLine={false} tickLine={false} width={44} />
              <ReferenceLine y={0} stroke="var(--border)" />
              <Tooltip
                formatter={(value, name) => [fmtTip(value), name]}
                labelStyle={{ fontWeight: 600, color: "var(--text)", fontSize: 12 }}
                contentStyle={{ fontSize: 12, borderRadius: 6, border: "1px solid var(--border)", boxShadow: "var(--shadow-md)" }}
              />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Bar dataKey="revenue" name="Revenue" fill="#3b82f6" radius={[3, 3, 0, 0]} maxBarSize={28}>
                {chartData.map((entry, i) => {
                  const today = new Date();
                  const isToday =
                    (chartTab === 0 && entry.date === today.toISOString().slice(0, 10)) ||
                    (chartTab === 1 && entry.month === today.getMonth() + 1) ||
                    (chartTab === 3 && entry.year  === today.getFullYear());
                  return <Cell key={i} fill={isToday ? "#3b82f6" : "#93c5fd"} />;
                })}
              </Bar>
              {hasCostData && (
                <Bar dataKey="cost" name="Cost" fill="#f59e0b" radius={[3, 3, 0, 0]} maxBarSize={28} />
              )}
              {hasCostData && (
                <Bar dataKey="profit" name="Profit" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={28}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={entry.profit >= 0 ? "#10b981" : "#ef4444"} />
                  ))}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        )}

        {!hasCostData && (
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-muted)", textAlign: "center" }}>
            Set basic (cost) prices on products to see cost & profit data in the chart.
          </p>
        )}
      </div>

      {/* ── Low stock ── */}
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", overflow: "hidden", boxShadow: "var(--shadow-xs)" }}>
        <div style={{ padding: "12px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 10 }}>
          {data.low_stock.length > 0 && (
            <span style={{
              background: "var(--danger)", color: "#fff", borderRadius: "50%",
              width: 20, height: 20, display: "inline-flex", alignItems: "center",
              justifyContent: "center", fontSize: 11, fontWeight: 700,
            }}>{data.low_stock.length}</span>
          )}
          <span style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>Low Stock</span>
        </div>
        {data.low_stock.length === 0 ? (
          <p style={{ margin: 0, padding: "18px 20px", color: "var(--text-muted)", fontSize: 13 }}>
            All products have sufficient stock.
          </p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "var(--surface-3)" }}>
                <th style={th}>Product</th>
                <th style={{ ...th, textAlign: "center" }}>Stock</th>
                <th style={{ ...th, textAlign: "center" }}>Reorder At</th>
                <th style={{ ...th, textAlign: "center" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.low_stock.map((p, i) => (
                <tr key={p.id} style={{ background: i % 2 === 0 ? "var(--surface)" : "var(--surface-2)" }}>
                  <td style={td}>{p.name}</td>
                  <td style={{ ...td, textAlign: "center", fontWeight: 700, color: "var(--danger)" }}>{p.stock_qty}</td>
                  <td style={{ ...td, textAlign: "center", color: "var(--text-muted)" }}>{p.reorder_level}</td>
                  <td style={{ ...td, textAlign: "center" }}>
                    {p.stock_qty === 0
                      ? <span className="badge" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Out of Stock</span>
                      : <span className="badge" style={{ background: "var(--warning-bg)", color: "var(--warning)" }}>Low Stock</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function PLRow({ label, value, fmtKs, minus, colored, bold, big }) {
  const isNeg = value < 0;
  const color = colored
    ? (value >= 0 ? "var(--success)" : "var(--danger)")
    : minus
    ? "var(--danger)"
    : "var(--text)";
  const display = minus
    ? `−${fmtKs(Math.abs(value))}`
    : colored && isNeg
    ? `−${fmtKs(Math.abs(value))}`
    : fmtKs(Math.abs(value));

  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ color: "var(--text-muted)", fontSize: big ? 12 : 11 }}>{label}</span>
      <span style={{ fontWeight: bold ? 700 : 400, color, fontSize: big ? 15 : 12 }}>{display}</span>
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>
      {children}
    </div>
  );
}

function ChartSummary({ tab, data, currentYear }) {
  const totalRev  = (arr) => arr.reduce((s, d) => s + d.revenue, 0);
  const totalOrd  = (arr) => arr.reduce((s, d) => s + d.orders, 0);
  const avgOrder  = (arr) => {
    const orders = totalOrd(arr);
    return orders > 0 ? Math.round(totalRev(arr) / orders) : 0;
  };

  const items = tab === 0
    ? [
        { label: "This Week Revenue", value: `${totalRev(data.weekly).toLocaleString()} ks` },
        { label: "Orders",            value: totalOrd(data.weekly) },
        { label: "Active Days",       value: `${data.weekly.filter(d => d.revenue > 0).length} / 7` },
        { label: "Avg Order Value",   value: `${avgOrder(data.weekly).toLocaleString()} ks` },
      ]
    : tab === 1
    ? [
        { label: `${currentYear} Revenue`, value: `${totalRev(data.monthly).toLocaleString()} ks` },
        { label: "Orders",                 value: totalOrd(data.monthly) },
        { label: "Avg / Month",            value: `${Math.round(totalRev(data.monthly) / 12).toLocaleString()} ks` },
        { label: "Avg Order Value",        value: `${avgOrder(data.monthly).toLocaleString()} ks` },
      ]
    : tab === 2
    ? [
        { label: "30-Day Revenue", value: `${totalRev(data.daily).toLocaleString()} ks` },
        { label: "Orders",         value: totalOrd(data.daily) },
        { label: "Active Days",    value: `${data.daily.filter(d => d.revenue > 0).length} / 30` },
        { label: "Avg Order Value",value: `${avgOrder(data.daily).toLocaleString()} ks` },
      ]
    : [
        { label: "All-Time Revenue", value: `${totalRev(data.yearly).toLocaleString()} ks` },
        { label: "All-Time Orders",  value: totalOrd(data.yearly) },
        { label: "Avg Order Value",  value: `${avgOrder(data.yearly).toLocaleString()} ks` },
      ];

  return (
    <div style={{ display: "flex", gap: 28, marginBottom: 16 }}>
      {items.map(item => (
        <div key={item.label}>
          <div style={{ fontSize: 11, color: "var(--text-light)", marginBottom: 2, textTransform: "uppercase", letterSpacing: "0.05em" }}>{item.label}</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: "var(--text)" }}>{item.value}</div>
        </div>
      ))}
    </div>
  );
}

function StatCard({ label, value, sub, accent, subColor = "var(--text-muted)" }) {
  return (
    <div className="stat-card" style={{ "--card-accent": accent }}>
      <div style={labelStyle}>{label}</div>
      <div style={valueStyle}>{value}</div>
      <div style={{ fontSize: 12, color: subColor, marginTop: 4 }}>{sub}</div>
    </div>
  );
}

const labelStyle = { fontSize: 11, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" };
const valueStyle = { fontSize: 20, fontWeight: 700, color: "var(--text)" };
const th = { padding: "10px 16px", textAlign: "left", fontWeight: 600, color: "var(--text-muted)", fontSize: 11, textTransform: "uppercase", letterSpacing: "0.05em" };
const td = { padding: "11px 16px", borderTop: "1px solid var(--border-2)" };
