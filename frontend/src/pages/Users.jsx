import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { getUsers, createUser, updateUser, deleteUser, getBranches, createBranch, updateBranch, deleteBranch } from "../api";

const ALL_TABS = ["Dashboard", "Sell", "Sales History", "Returns", "Products", "Inventory", "Defects", "Users"];
const ROLE_DEFAULTS = {
  admin: ALL_TABS,
  staff: ["Sell", "Returns", "Products"],
};

export default function Users() {
  const [users,    setUsers]    = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading,  setLoading]  = useState(true);

  const [showAdd,    setShowAdd]    = useState(false);
  const [addForm,    setAddForm]    = useState({ name: "", email: "", password: "", role: "staff", branch_id: "" });
  const [addError,   setAddError]   = useState("");
  const [saving,     setSaving]     = useState(false);

  const [permUser,    setPermUser]    = useState(null);
  const [permChecked, setPermChecked] = useState([]);

  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", role: "staff", password: "", branch_id: "" });
  const [editPerms, setEditPerms] = useState([]);

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [showBranches,  setShowBranches]  = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const [u, b] = await Promise.all([getUsers(), getBranches()]);
      setUsers(u);
      setBranches(b);
    } finally {
      setLoading(false);
    }
  }

  function branchName(id) {
    return branches.find(b => b.id === id)?.name ?? "—";
  }

  function openAdd() {
    setAddForm({ name: "", email: "", password: "", role: "staff", branch_id: "" });
    setAddError("");
    setShowAdd(true);
  }

  async function handleAddSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setAddError("");
    try {
      const payload = { ...addForm, branch_id: addForm.branch_id || null };
      const newUser = await createUser(payload);
      setUsers(prev => [...prev, newUser]);
      setShowAdd(false);
      setPermChecked(ROLE_DEFAULTS[newUser.role] ?? []);
      setPermUser(newUser);
    } catch (err) {
      setAddError(err.response?.data?.detail ?? "Failed to create user");
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePerms() {
    if (!permUser) return;
    setSaving(true);
    try {
      const updated = await updateUser(permUser.id, { permissions: permChecked });
      setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
      setPermUser(null);
    } finally {
      setSaving(false);
    }
  }

  function openEdit(user) {
    setEditUser(user);
    setEditForm({ name: user.name ?? "", role: user.role, password: "", branch_id: user.branch_id ?? "" });
    setEditPerms(user.permissions ?? ROLE_DEFAULTS[user.role] ?? []);
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { name: editForm.name, role: editForm.role, permissions: editPerms, branch_id: editForm.branch_id || null };
      if (editForm.password) payload.password = editForm.password;
      const updated = await updateUser(editUser.id, payload);
      setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
      setEditUser(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(user) {
    await deleteUser(user.id);
    setUsers(prev => prev.filter(u => u.id !== user.id));
    setConfirmDelete(null);
  }

  return (
    <div className="page-enter" style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 56px)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--brand)", margin: 0 }}>User Management</h1>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "4px 0 0" }}>
            Manage staff accounts, page access, and branch assignments
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-secondary" onClick={() => setShowBranches(true)}>
            🏪 Manage Branches
          </button>
          <button className="btn-primary" onClick={openAdd}>+ Add User</button>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}>Loading…</div>
      ) : (
        <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ flex: 1, overflowY: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid var(--border)" }}>
                {["Name", "Email", "Role", "Branch", "Accessible Pages", "Actions"].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map(u => {
                const perms = u.permissions ?? ROLE_DEFAULTS[u.role] ?? [];
                return (
                  <tr key={u.id} style={{ borderBottom: "1px solid var(--border-2)" }}>
                    <td style={{ padding: "10px 14px", fontWeight: 600 }}>{u.name ?? "—"}</td>
                    <td style={{ padding: "10px 14px", color: "var(--text-muted)", fontSize: 13 }}>{u.email ?? "—"}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <RoleBadge role={u.role} />
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      {u.branch_id ? (
                        <span style={{
                          display: "inline-block", padding: "2px 9px", borderRadius: 99,
                          fontSize: 11, fontWeight: 600,
                          background: "var(--surface-3)", color: "var(--text-2)",
                          border: "1px solid var(--border)",
                        }}>
                          {branchName(u.branch_id)}
                        </span>
                      ) : (
                        <span style={{ color: "var(--text-light)", fontSize: 12 }}>All branches</span>
                      )}
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {perms.map(p => (
                          <span key={p} style={{
                            padding: "1px 7px", borderRadius: 4, fontSize: 11, fontWeight: 600,
                            background: "var(--surface-3)", color: "var(--text-2)", border: "1px solid var(--border)",
                          }}>{p}</span>
                        ))}
                      </div>
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="btn-sm" onClick={() => openEdit(u)}>Edit</button>
                        <button className="btn-sm btn-danger" onClick={() => setConfirmDelete(u)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: "36px 14px", textAlign: "center", color: "var(--text-muted)" }}>
                    No users yet. Click <strong>+ Add User</strong> to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* ── Add User Modal ── */}
      {showAdd && (
        <Modal title="Add New User" onClose={() => setShowAdd(false)}>
          <form onSubmit={handleAddSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Field label="Full Name">
              <input value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Jane Smith" />
            </Field>
            <Field label="Email">
              <input type="email" value={addForm.email} onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} required placeholder="user@example.com" />
            </Field>
            <Field label="Password">
              <input type="password" value={addForm.password} onChange={e => setAddForm(f => ({ ...f, password: e.target.value }))} required placeholder="At least 6 characters" minLength={6} />
            </Field>
            <Field label="Role">
              <select value={addForm.role} onChange={e => setAddForm(f => ({ ...f, role: e.target.value }))}>
                <option value="staff">Staff — limited access</option>
                <option value="admin">Admin — full access</option>
              </select>
            </Field>
            <Field label="Branch">
              <select value={addForm.branch_id} onChange={e => setAddForm(f => ({ ...f, branch_id: e.target.value }))}>
                <option value="">— No branch (all access) —</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}{b.address ? ` — ${b.address}` : ""}</option>)}
              </select>
            </Field>
            {addError && (
              <div style={{ background: "var(--danger-bg)", color: "var(--danger)", border: "1px solid #fecaca", borderRadius: "var(--radius-sm)", padding: "8px 12px", fontSize: 13 }}>
                {addError}
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="button" className="btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Creating…" : "Create User →"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Permissions Step ── */}
      {permUser && (
        <Modal title={`Set Page Access — ${permUser.name}`} onClose={() => setPermUser(null)}>
          <div style={{ marginBottom: 14, padding: "10px 14px", background: "var(--primary-light)", borderRadius: "var(--radius-sm)", fontSize: 13 }}>
            User <strong>{permUser.name}</strong> created as <RoleBadge role={permUser.role} inline />.
            Select which pages they can access:
          </div>
          <PermissionsGrid checked={permChecked} onChange={setPermChecked} />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <button className="btn-ghost" onClick={() => setPermUser(null)}>Skip (use role defaults)</button>
            <button className="btn-primary" disabled={saving} onClick={handleSavePerms}>
              {saving ? "Saving…" : "Save Access"}
            </button>
          </div>
        </Modal>
      )}

      {/* ── Edit Modal ── */}
      {editUser && (
        <Modal title="Edit User" onClose={() => setEditUser(null)}>
          <form onSubmit={handleEditSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <Field label="Full Name">
              <input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required />
            </Field>
            <Field label="Role">
              <select value={editForm.role} onChange={e => {
                const r = e.target.value;
                setEditForm(f => ({ ...f, role: r }));
                setEditPerms(ROLE_DEFAULTS[r] ?? []);
              }}>
                <option value="staff">Staff — limited access</option>
                <option value="admin">Admin — full access</option>
              </select>
            </Field>
            <Field label="Branch">
              <select value={editForm.branch_id} onChange={e => setEditForm(f => ({ ...f, branch_id: e.target.value }))}>
                <option value="">— No branch (all access) —</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}{b.address ? ` — ${b.address}` : ""}</option>)}
              </select>
            </Field>
            <Field label="New Password (leave blank to keep current)">
              <input type="password" value={editForm.password} onChange={e => setEditForm(f => ({ ...f, password: e.target.value }))} placeholder="Enter new password…" />
            </Field>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>
                Page Access
              </div>
              <PermissionsGrid checked={editPerms} onChange={setEditPerms} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button type="button" className="btn-ghost" onClick={() => setEditUser(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Confirm Delete ── */}
      {confirmDelete && (
        <Modal title="Delete User" onClose={() => setConfirmDelete(null)}>
          <p style={{ marginBottom: 18, fontSize: 14 }}>
            Delete <strong>{confirmDelete.name}</strong> ({confirmDelete.email})?<br />
            <span style={{ color: "var(--text-muted)", fontSize: 13 }}>This action cannot be undone.</span>
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn-ghost" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button className="btn-danger" onClick={() => handleDelete(confirmDelete)}>Delete</button>
          </div>
        </Modal>
      )}

      {/* ── Manage Branches Modal ── */}
      {showBranches && (
        <BranchesModal
          branches={branches}
          onClose={() => setShowBranches(false)}
          onChange={async () => {
            const b = await getBranches();
            setBranches(b);
          }}
        />
      )}
    </div>
  );
}

// ── Branch Management Modal ────────────────────────────────────

function BranchesModal({ branches, onClose, onChange }) {
  const [form,     setForm]     = useState({ name: "", address: "" });
  const [editId,   setEditId]   = useState(null);
  const [error,    setError]    = useState("");
  const [saving,   setSaving]   = useState(false);

  function startEdit(b) {
    setEditId(b.id);
    setForm({ name: b.name, address: b.address ?? "" });
    setError("");
  }
  function cancelEdit() { setEditId(null); setForm({ name: "", address: "" }); setError(""); }

  async function handleSave() {
    const name = form.name.trim();
    if (!name) return;
    setSaving(true);
    setError("");
    try {
      if (editId) {
        await updateBranch(editId, { name, address: form.address.trim() || null });
      } else {
        await createBranch({ name, address: form.address.trim() || null });
      }
      cancelEdit();
      await onChange();
    } catch (e) {
      setError(e.response?.data?.detail || "Error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm("Delete this branch? Staff assigned to it will lose their branch assignment.")) return;
    setSaving(true);
    try {
      await deleteBranch(id);
      await onChange();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 1000, backdropFilter: "blur(3px)",
    }}>
      <div style={{
        background: "var(--surface)", borderRadius: "var(--radius-lg)",
        boxShadow: "0 20px 60px rgba(0,0,0,0.22)",
        padding: "1.75rem", width: "100%", maxWidth: 560,
        maxHeight: "80vh", display: "flex", flexDirection: "column",
        animation: "scaleIn 0.15s ease-out both",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "var(--brand)" }}>🏪 Manage Branches</div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--text-muted)", lineHeight: 1, padding: "0 4px" }}>×</button>
        </div>

        {/* Branch list */}
        <div style={{ flex: 1, overflowY: "auto", marginBottom: 16 }}>
          {branches.length === 0 && (
            <p style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
              No branches yet. Add your first branch below.
            </p>
          )}
          {branches.map(b => (
            <div key={b.id} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "10px 14px", borderBottom: "1px solid var(--border-2)",
              background: editId === b.id ? "var(--primary-light)" : "transparent",
              borderRadius: editId === b.id ? "var(--radius-sm)" : 0,
            }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>{b.name}</div>
                {b.address && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1 }}>{b.address}</div>}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn-sm" onClick={() => startEdit(b)}>Edit</button>
                <button className="btn-sm btn-danger" onClick={() => handleDelete(b.id)} disabled={saving}>Delete</button>
              </div>
            </div>
          ))}
        </div>

        {/* Add / Edit form */}
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>
            {editId ? "Edit Branch" : "Add New Branch"}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <input
              placeholder="Branch name *"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              onKeyDown={e => e.key === "Enter" && handleSave()}
            />
            <input
              placeholder="Address (optional)"
              value={form.address}
              onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
              onKeyDown={e => e.key === "Enter" && handleSave()}
            />
            {error && <p style={{ color: "var(--danger)", fontSize: 12, margin: 0 }}>{error}</p>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              {editId && <button className="btn-ghost" onClick={cancelEdit}>Cancel</button>}
              <button className="btn-primary" onClick={handleSave} disabled={saving || !form.name.trim()}>
                {saving ? "Saving…" : editId ? "Save Changes" : "Add Branch"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────

function PermissionsGrid({ checked, onChange }) {
  function toggle(tab) {
    onChange(prev => prev.includes(tab) ? prev.filter(t => t !== tab) : [...prev, tab]);
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
      {ALL_TABS.map(tab => {
        const on = checked.includes(tab);
        return (
          <label key={tab} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "8px 12px", borderRadius: "var(--radius-sm)", cursor: "pointer",
            border: `1px solid ${on ? "var(--primary)" : "var(--border)"}`,
            background: on ? "var(--primary-light)" : "var(--surface)",
            color: on ? "var(--primary)" : "var(--text)",
            fontWeight: on ? 600 : 400, fontSize: 13,
            transition: "all 0.12s",
          }}>
            <input
              type="checkbox"
              checked={on}
              onChange={() => toggle(tab)}
              style={{ width: 14, height: 14, accentColor: "var(--primary)", flexShrink: 0 }}
            />
            {tab}
          </label>
        );
      })}
    </div>
  );
}

function RoleBadge({ role, inline }) {
  const styles = {
    admin: { background: "rgba(234,111,15,0.12)", color: "var(--orange)", border: "rgba(234,111,15,0.25)" },
    staff: { background: "var(--primary-light)",  color: "var(--primary)", border: "rgba(46,125,209,0.2)" },
  };
  const s = styles[role] ?? styles.staff;
  const badge = (
    <span style={{
      display: "inline-block",
      padding: "2px 10px", borderRadius: 99, fontSize: 11, fontWeight: 700, textTransform: "uppercase",
      background: s.background, color: s.color, border: `1px solid ${s.border}`,
    }}>
      {role}
    </span>
  );
  return inline ? <span style={{ verticalAlign: "middle" }}>{badge}</span> : badge;
}

function Modal({ title, onClose, children }) {
  return createPortal(
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)",
      overflowY: "auto", zIndex: 1000, backdropFilter: "blur(3px)",
    }}>
      <div style={{
        minHeight: "100vh", display: "flex",
        alignItems: "center", justifyContent: "center",
        padding: "24px 16px", boxSizing: "border-box",
      }}>
        <div style={{
          background: "var(--surface)", borderRadius: "var(--radius-lg)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.22)",
          padding: "1.75rem", width: "100%", maxWidth: 520,
          animation: "scaleIn 0.15s ease-out both",
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--brand)" }}>{title}</div>
            <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--text-muted)", lineHeight: 1, padding: "0 4px" }}>×</button>
          </div>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", display: "block", marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </label>
      {children}
    </div>
  );
}
