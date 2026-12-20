"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { useEscape } from "@/lib/a11y";
import { getSession } from "@/lib/session";
import AdminUsersApi from "@/components/AdminUsersApi";
import MiniStat from "@/components/MiniStat";
import { AUTH_MODE } from "@/lib/auth";
import {
  ROLES,
  ROLE_INFO,
  STATUS_BADGE,
  STATUS_LABEL,
  activeOwners,
  checkEmail,
  loadUsers,
  nameFromEmail,
  saveUsers,
  type Role,
  type User,
  type UserStatus,
} from "@/lib/users";

const TABS = ["All", "Active", "Invited", "Disabled"] as const;
type Tab = (typeof TABS)[number];

const LAST_OWNER_MSG = "At least one active Owner is required. Make someone else an Owner first.";

// Demo mode keeps the list in this browser. With the backend (api mode) the list comes from /admin/users.
export default function AdminUsers() {
  return AUTH_MODE === "api" ? <AdminUsersApi /> : <AdminUsersLocal />;
}

function AdminUsersLocal() {
  const [users, setUsers] = useState<User[]>([]);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const [formOpen, setFormOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Editor");
  const [error, setError] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    setUsers(loadUsers());
    setMe((getSession()?.email ?? "").toLowerCase());
    setReady(true);
  }, []);

  function persist(next: User[]) {
    setUsers(next);
    if (!saveUsers(next)) setMsg("Saved for this session only (storage blocked or full).");
  }

  const isLastOwner = (u: User) => u.role === "Owner" && u.status === "active" && activeOwners(users) <= 1;
  const isMe = (u: User) => me !== "" && u.email.toLowerCase() === me;
  const SELF_MSG = "You cannot change your own role, deactivate or remove yourself. Ask another Owner to do it.";

  function closeForm() {
    setEditId(null);
    setFormOpen(false);
    setEmail("");
    setName("");
    setRole("Editor");
    setError("");
  }

  function invite() {
    const e = email.trim().toLowerCase();
    const err = checkEmail(e, editId ? users.filter((x) => x.id !== editId) : users);
    if (err) {
      setError(err);
      return;
    }
    if (editId) {
      const target = users.find((x) => x.id === editId);
      if (target && isLastOwner(target) && role !== "Owner") {
        setError(LAST_OWNER_MSG);
        return;
      }
      persist(users.map((x) => (x.id === editId ? { ...x, email: e, name: name.trim() || nameFromEmail(e), role } : x)));
      setMsg((name.trim() || nameFromEmail(e)) + " was updated.");
      closeForm();
      return;
    }
    const user: User = {
      id: "u" + Date.now(),
      name: name.trim() || nameFromEmail(e),
      email: e,
      role,
      status: "invited",
      last: "-",
    };
    persist([user, ...users]);
    setMsg("Invite for " + e + " created as " + role + ". Sending email will be connected to the backend later.");
    closeForm();
  }

  function startEdit(u: User) {
    setEditId(u.id);
    setEmail(u.email);
    setName(u.name);
    setRole(u.role);
    setError("");
    setMsg("");
    setConfirmId(null);
    setFormOpen(true);
  }

  function changeRole(u: User, next: Role) {
    if (isMe(u) && next !== u.role) {
      setMsg(SELF_MSG);
      return;
    }
    if (isLastOwner(u) && next !== "Owner") {
      setMsg(LAST_OWNER_MSG);
      return;
    }
    persist(users.map((x) => (x.id === u.id ? { ...x, role: next } : x)));
    setMsg("");
  }

  function setStatus(u: User, status: UserStatus) {
    if (isMe(u) && status !== "active") {
      setMsg(SELF_MSG);
      return;
    }
    if (isLastOwner(u) && status !== "active") {
      setMsg(LAST_OWNER_MSG);
      return;
    }
    persist(users.map((x) => (x.id === u.id ? { ...x, status } : x)));
    setMsg("");
  }

  function remove(u: User) {
    if (isMe(u)) {
      setMsg(SELF_MSG);
      setConfirmId(null);
      return;
    }
    if (isLastOwner(u)) {
      setMsg(LAST_OWNER_MSG);
      setConfirmId(null);
      return;
    }
    persist(users.filter((x) => x.id !== u.id));
    setConfirmId(null);
    setMsg(u.name + " removed.");
  }

  const count = (st: UserStatus) => users.filter((u) => u.status === st).length;
  const q = query.trim().toLowerCase();
  const rows = users.filter((u) => {
    if (tab !== "All" && STATUS_LABEL[u.status] !== tab) return false;
    return !q || u.name.toLowerCase().includes(q) || u.email.includes(q);
  });

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="users" size={22} /></span>
          <div className="stat-value">{users.length}</div>
          <div className="stat-label">Admin users</div>
        </div>
        <MiniStat label="Active now" value={String(count("active"))} icon="check" variant="plain" tone="light" />
        <MiniStat label="Pending invites" value={String(count("invited"))} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="dash-row">
        <div className="card">
          <div className="content-toolbar">
            <label className="search content-search">
              <Icon name="search" size={18} />
              <input type="search" placeholder="Search name or email..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
            </label>
            <div className="tabs">
              {TABS.map((t) => (
                <button key={t} type="button" className={"tab" + (tab === t ? " active" : "")} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
            <div className="spacer" />
            <button type="button" className="btn btn-primary" onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
              <Icon name="plus" size={18} /> {formOpen ? "Close" : "Invite user"}
            </button>
          </div>

          {formOpen ? (
            <div className="shop-form">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="inv-email">Email</label>
                  <input
                    id="inv-email"
                    type="email"
                    value={email}
                    onChange={(ev) => {
                      setEmail(ev.target.value);
                      setError("");
                    }}
                    placeholder="name@getsaleproof.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="inv-name">Name (optional)</label>
                  <input id="inv-name" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Sara Khan" />
                </div>
                <div className="field">
                  <label htmlFor="inv-role">Role</label>
                  <select id="inv-role" className="select-input" value={role} onChange={(ev) => setRole(ev.target.value as Role)}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="url-preview">{ROLE_INFO[role]}</p>
              {error ? <p role="alert" className="form-error">{error}</p> : null}
              <div className="pub-actions">
                <button type="button" className="btn btn-primary" onClick={invite}>
                  <Icon name="check" size={18} /> {editId ? "Save changes" : "Send invite"}
                </button>
                <button type="button" className="btn" onClick={closeForm}>Cancel</button>
              </div>
            </div>
          ) : null}

          {msg ? <p role="status" className="muted notice">{msg}</p> : null}

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last login</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="shop-cell">
                        <span className="pop-avatar">{u.name.charAt(0).toUpperCase()}</span>
                        <div className="pop-body">
                          <strong>{u.name}{isMe(u) ? " (you)" : ""}</strong>
                          <span className="muted">{u.email}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <select
                        className="select-input select-sm"
                        value={u.role}
                        onChange={(ev) => changeRole(u, ev.target.value as Role)}
                        aria-label={"Role for " + u.name}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td><span className={"badge " + STATUS_BADGE[u.status]}>{STATUS_LABEL[u.status]}</span></td>
                    <td>{u.last}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn" onClick={() => startEdit(u)}>Edit</button>
                        {u.status === "invited" ? (
                          <button type="button" className="btn" onClick={() => setMsg("Invite sent again to " + u.email + " (simulated).")}>
                            Resend
                          </button>
                        ) : u.status === "active" ? (
                          <button type="button" className="btn" onClick={() => setStatus(u, "disabled")}>Deactivate</button>
                        ) : (
                          <button type="button" className="btn" onClick={() => setStatus(u, "active")}>Activate</button>
                        )}
                        {confirmId === u.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => remove(u)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" aria-label={"Remove " + u.name} onClick={() => setConfirmId(u.id)}>Remove</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {ready && rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="muted empty">No users match.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Roles</h3>
          </div>
          <ul className="role-list">
            {ROLES.map((r) => (
              <li key={r}>
                <div className="role-top">
                  <strong>{r}</strong>
                  <span className="badge badge-live">{users.filter((u) => u.role === r).length}</span>
                </div>
                <span className="muted">{ROLE_INFO[r]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}