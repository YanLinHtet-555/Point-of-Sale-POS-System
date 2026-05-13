import { useState } from "react";
import { login } from "../api";

export default function Login({ onLogin }) {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]       = useState("");
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      sessionStorage.setItem("token", data.access_token);
      const userInfo = { name: data.name, role: data.role, permissions: data.permissions ?? null };
      sessionStorage.setItem("user", JSON.stringify(userInfo));
      onLogin(userInfo);
    } catch (err) {
      setError(err.response?.data?.detail ?? "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: "100vh",
      height: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(150deg, #1c3a6e 0%, #111e3a 45%, #1a2f5e 100%)",
    }}>
      <div style={{
        background: "rgba(255, 255, 255, 0.10)",
        backdropFilter: "blur(28px) saturate(180%)",
        WebkitBackdropFilter: "blur(28px) saturate(180%)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "0 8px 40px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.15)",
        border: "1px solid rgba(255,255,255,0.20)",
        padding: "2.5rem 2rem",
        width: "100%",
        maxWidth: 380,
      }}>
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ fontSize: 22, fontWeight: 800, color: "#ffffff", letterSpacing: "-0.01em", textShadow: "0 1px 8px rgba(0,0,0,0.30)" }}>
            NetXQuad - POS
          </div>
          <div style={{ color: "rgba(255,255,255,0.55)", fontSize: 13, marginTop: 5 }}>
            Sign in to continue
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label style={lbl}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoFocus
              placeholder="you@example.com"
              style={inputStyle}
              className="login-input"
            />
          </div>

          <div>
            <label style={lbl}>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              style={inputStyle}
              className="login-input"
            />
          </div>

          {error && (
            <div style={{
              background: "rgba(239,68,68,0.20)",
              color: "#fca5a5",
              border: "1px solid rgba(239,68,68,0.35)",
              borderRadius: "var(--radius-sm)",
              padding: "8px 12px",
              fontSize: 13,
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: 4,
              padding: "0.70rem",
              background: "var(--primary)",
              color: "#fff",
              border: "none",
              borderRadius: "var(--radius)",
              fontSize: 14,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.70 : 1,
              boxShadow: "0 2px 12px rgba(46,125,209,0.40)",
            }}
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}

const lbl = { fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.65)", display: "block", marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.05em" };
const inputStyle = {
  background: "rgba(255,255,255,0.12)",
  border: "1px solid rgba(255,255,255,0.22)",
  color: "#ffffff",
  borderRadius: "var(--radius-sm)",
};
