import { useState } from "react";
import POS from "./pages/POS";
import Products from "./pages/Products";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import Sales from "./pages/Sales";
import Returns from "./pages/Returns";
import Defects from "./pages/Defects";
import Users from "./pages/Users";
import Login from "./pages/Login";
import "./index.css";

const ALL_ADMIN_TABS = ["Dashboard", "Sell", "Sales History", "Returns", "Products", "Inventory", "Defects", "Users"];
const STAFF_TABS = ["Sell", "Returns", "Products"];

const NAV_GROUPS = [
  { label: "Management", tabs: ["Dashboard", "Products", "Inventory", "Users"] },
  { label: "Operations", tabs: ["Sell", "Sales History", "Returns", "Defects"] },
];

function resolveTabs(user) {
  if (!user) return STAFF_TABS;
  if (user.permissions && user.permissions.length > 0) {
    return ALL_ADMIN_TABS.filter(t => user.permissions.includes(t));
  }
  return user.role === "admin" ? ALL_ADMIN_TABS : STAFF_TABS;
}

function readSession() {
  try {
    const raw = sessionStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(readSession);
  const tabs = resolveTabs(user);
  const [tab, setTab]           = useState(() => tabs[0]);
  const [mobileView, setMobileView] = useState(false);
  const [navOpen, setNavOpen]   = useState(false);

  function handleLogin(u) {
    setUser(u);
    setTab(resolveTabs(u)[0]);
  }

  function handleLogout() {
    sessionStorage.clear();
    setUser(null);
  }

  function switchTab(t) {
    setTab(t);
    setNavOpen(false);
  }

  if (!user) return <Login onLogin={handleLogin} />;

  const navContent = (
    <div className="nav-inner">
      <div className="nav-logo">NetXQuad - POS</div>

      <div className="nav-menu">
        {NAV_GROUPS.map(group => {
          const visible = group.tabs.filter(t => tabs.includes(t));
          if (visible.length === 0) return null;
          return (
            <div key={group.label} className="nav-group">
              <div className="nav-group-label">{group.label}</div>
              {visible.map(t => (
                <button
                  key={t}
                  onClick={() => switchTab(t)}
                  className={`nav-btn${tab === t ? " active" : ""}`}
                >
                  {t}
                </button>
              ))}
            </div>
          );
        })}
      </div>

      <div className="nav-footer">
        <div style={{ fontSize: 13, fontWeight: 600, color: "#ffffff", marginBottom: 2, textShadow: "0 1px 4px rgba(0,0,0,0.3)" }}>
          {user.name ?? user.email}
        </div>
        {user.branch_name && (
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.65)", marginBottom: 4, letterSpacing: "0.02em" }}>
            {user.branch_name}
          </div>
        )}

        {/* View toggle */}
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.45)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>View</div>
          <div style={{ display: "flex", background: "rgba(0,0,0,0.25)", borderRadius: "var(--radius-sm)", padding: 2, gap: 2 }}>
            <button
              onClick={() => setMobileView(false)}
              style={{
                flex: 1, padding: "4px 0", borderRadius: "var(--radius-sm)",
                border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600,
                background: !mobileView ? "rgba(255,255,255,0.20)" : "transparent",
                color: !mobileView ? "#ffffff" : "rgba(255,255,255,0.45)",
                transition: "all 0.15s",
              }}
            >Desktop</button>
            <button
              onClick={() => setMobileView(true)}
              style={{
                flex: 1, padding: "4px 0", borderRadius: "var(--radius-sm)",
                border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600,
                background: mobileView ? "rgba(255,255,255,0.20)" : "transparent",
                color: mobileView ? "#ffffff" : "rgba(255,255,255,0.45)",
                transition: "all 0.15s",
              }}
            >Mobile</button>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{
            padding: "1px 8px",
            borderRadius: 99,
            fontSize: "0.6875rem",
            fontWeight: 600,
            background: user.role === "admin" ? "rgba(251,146,60,0.25)" : "rgba(255,255,255,0.14)",
            color: user.role === "admin" ? "#fed7aa" : "rgba(255,255,255,0.75)",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            border: `1px solid ${user.role === "admin" ? "rgba(251,146,60,0.35)" : "rgba(255,255,255,0.20)"}`,
          }}>
            {user.role}
          </span>
          <button
            onClick={handleLogout}
            style={{
              padding: "4px 12px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid rgba(255,255,255,0.45)",
              background: "rgba(255,255,255,0.15)",
              color: "#ffffff",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "background 0.15s, border-color 0.15s",
            }}
            onMouseEnter={e => { e.target.style.background = "rgba(255,255,255,0.25)"; e.target.style.borderColor = "rgba(255,255,255,0.70)"; }}
            onMouseLeave={e => { e.target.style.background = "rgba(255,255,255,0.15)"; e.target.style.borderColor = "rgba(255,255,255,0.45)"; }}
          >
            Log out
          </button>
        </div>
      </div>
    </div>
  );

  /* ── Mobile layout ── */
  if (mobileView) {
    return (
      <div style={{ minHeight: "100vh", background: "var(--bg)", display: "flex", flexDirection: "column" }}>
        {/* Top bar */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 16px",
          background: "linear-gradient(135deg, #1c3a6e 0%, #111e3a 100%)",
          boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
          position: "sticky", top: 0, zIndex: 100,
        }}>
          <button
            onClick={() => setNavOpen(v => !v)}
            style={{
              background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.30)",
              color: "#fff", borderRadius: "var(--radius-sm)", padding: "6px 10px",
              fontSize: 16, cursor: "pointer", lineHeight: 1,
            }}
          >☰</button>
          <span style={{ fontWeight: 700, fontSize: 14, color: "#fff" }}>{tab}</span>
          <span style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", fontWeight: 500 }}>
            {user.name ?? user.email}
          </span>
        </div>

        {/* Slide-in nav overlay */}
        {navOpen && (
          <>
            <div
              onClick={() => setNavOpen(false)}
              style={{
                position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
                zIndex: 200, backdropFilter: "blur(2px)",
              }}
            />
            <nav style={{
              position: "fixed", top: 0, left: 0, bottom: 0, width: 240,
              background: "linear-gradient(150deg, #1c3a6e 0%, #111e3a 45%, #1a2f5e 100%)",
              zIndex: 201, overflowY: "auto",
              boxShadow: "4px 0 24px rgba(0,0,0,0.4)",
            }}>
              {navContent}
            </nav>
          </>
        )}

        {/* Page content */}
        <main style={{ flex: 1, padding: "16px 12px", overflowX: "hidden" }}>
          {tab === "Dashboard"     && <Dashboard />}
          {tab === "Sell"          && <POS />}
          {tab === "Sales History" && <Sales />}
          {tab === "Products"      && <Products />}
          {tab === "Inventory"     && <Inventory />}
          {tab === "Returns"       && <Returns />}
          {tab === "Defects"       && <Defects />}
          {tab === "Users"         && <Users />}
        </main>
      </div>
    );
  }

  /* ── Desktop layout ── */
  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "linear-gradient(150deg, #1c3a6e 0%, #111e3a 45%, #1a2f5e 100%)" }}>
      <nav className="nav-root">
        {navContent}
      </nav>

      <main className="main-content" style={{ flex: 1 }}>
        {tab === "Dashboard"     && <Dashboard />}
        {tab === "Sell"          && <POS />}
        {tab === "Sales History" && <Sales />}
        {tab === "Products"      && <Products />}
        {tab === "Inventory"     && <Inventory />}
        {tab === "Returns"       && <Returns />}
        {tab === "Defects"       && <Defects />}
        {tab === "Users"         && <Users />}
      </main>
    </div>
  );
}
