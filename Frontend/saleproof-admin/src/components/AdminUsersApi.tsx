"use client";

// Admin Users on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as AdminUsers (demo mode, saved in the browser),
// but the list, search, paging and every change go to /admin/users. The server enforces the rules (own account, last Owner).

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { getSession } from "@/lib/session";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { ROLES, ROLE_INFO, STATUS_BADGE, STATUS_LABEL, type Role, type User } from "@/lib/users";
import { changedFields, errorText, linkUrl, usersPath, type UsersTab } from "@/lib/usersApi";

const TABS: UsersTab[] = ["All", "Active", "Invited", "Disabled"];
const SELF_MSG = "You cannot change your own role, deactivate or remove yourself. Ask another Owner to do it.";

type ListRes = { items: User[]; page: number; limit: number; total: number; pages: number };
type Summary = { total: number; status: { active: number; invited: number; disabled: number }; role: Record<Role, number> };
type Invite = { token: string; kind: "invite" | "reset"; expiresAt: string };
type ShownLink = { who: string; url: string; kind: Invite["kind"]; expiresAt: string };

export default function AdminUsersApi() {
  const [me, setMe] = useState("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<UsersTab>("All");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));
  const [shown, setShown] = useState<ShownLink | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Editor");
  const [error, setError] = useState("");

  useEffect(() => setMe((getSession()?.email ?? "").toLowerCase()), []);

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, tab]);

  const list = useApiQuery<ListRes>(keys.users.list(page, search, tab === "All" ? "" : tab.toLowerCase()), usersPath(page, search, tab), {
    keepPrevious: true,
    staleTime: 15_000,
  });
  const summary = useApiQuery<Summary>(keys.users.summary, "/admin/users/summary", { staleTime: 15_000 });

  const create = useApiMutation<{ user: User; invite: Invite }, { email: string; name: string; role: Role }>("POST", "/admin/users", { invalidate: [keys.users.all] });
  const update = useApiMutation<{ user: User }, { id: string; name?: string; role?: Role; active?: boolean }>("PATCH", (b) => "/admin/users/" + b.id, {
    invalidate: [keys.users.all],
    toBody: ({ id: _id, ...patch }) => patch,
  });
  const remove = useApiMutation<void, { id: string }>("DELETE", (b) => "/admin/users/" + b.id, { invalidate: [keys.users.all] });
  const makeLink = useApiMutation<Invite, { id: string }>("POST", (b) => "/admin/users/" + b.id + "/link", { toBody: () => undefined });
  const busy = create.isPending || update.isPending || remove.isPending || makeLink.isPending;

  const rows = list.data?.items ?? [];
  const isMe = (u: User) => me !== "" && u.email.toLowerCase() === me;
  const count = summary.data;

  function showLink(who: string, invite: Invite) {
    setShown({ who, url: linkUrl(window.location.origin, invite.token), kind: invite.kind, expiresAt: invite.expiresAt });
  }

  function closeForm() {
    setEditId(null);
    setFormOpen(false);
    setEmail("");
    setName("");
    setRole("Editor");
    setError("");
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

  async function submit() {
    setError("");
    const cleanName = name.trim();
    try {
      if (editId) {
        const target = rows.find((x) => x.id === editId);
        if (!target) return closeForm();
        if (!cleanName) return setError("Enter a name.");
        const patch = changedFields({ name: target.name, role: target.role }, { name: cleanName, role });
        if (Object.keys(patch).length === 0) return closeForm();
        if (isMe(target) && patch.role) return setError(SELF_MSG);
        await update.mutateAsync({ id: editId, ...patch });
        setMsg(cleanName + " was updated.");
        return closeForm();
      }
      const e = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setError("Enter a valid email address.");
      if (!cleanName) return setError("Enter a name.");
      const res = await create.mutateAsync({ email: e, name: cleanName, role });
      showLink(res.user.name, res.invite);
      setMsg(res.user.name + " was added as " + res.user.role + ". Send them the link below.");
      closeForm();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function change(u: User, patch: { role?: Role; active?: boolean }, done?: string) {
    if (isMe(u)) return setMsg(SELF_MSG);
    try {
      await update.mutateAsync({ id: u.id, ...patch });
      setMsg(done ?? "");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  async function newLink(u: User) {
    try {
      showLink(u.name, await makeLink.mutateAsync({ id: u.id }));
      setMsg("");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  async function del(u: User) {
    setConfirmId(null);
    if (isMe(u)) return setMsg(SELF_MSG);
    try {
      await remove.mutateAsync({ id: u.id });
      setMsg(u.name + " removed.");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg("Link copied.");
    } catch {
      setMsg("Could not copy. Select the link and copy it by hand.");
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="users" size={22} /></span>
          <div className="stat-value">{count ? count.total : "-"}</div>
          <div className="stat-label">Admin users</div>
        </div>
        <MiniStat label="Active now" value={count ? String(count.status.active) : "-"} icon="check" variant="plain" tone="light" />
        <MiniStat label="Pending invites" value={count ? String(count.status.invited) : "-"} icon="clock" variant="plain" tone="dark" />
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
              <Icon name="plus" size={18} /> {formOpen ? "Close" : "Add user"}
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
                    disabled={editId !== null}
                    onChange={(ev) => {
                      setEmail(ev.target.value);
                      setError("");
                    }}
                    placeholder="name@getsaleproof.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="inv-name">Name</label>
                  <input id="inv-name" value={name} maxLength={80} onChange={(ev) => setName(ev.target.value)} placeholder="Sara Khan" />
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
                <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
                  <Icon name="check" size={18} /> {busy ? "Saving..." : editId ? "Save changes" : "Add user"}
                </button>
                <button type="button" className="btn" onClick={closeForm}>Cancel</button>
              </div>
            </div>
          ) : null}

          {shown ? (
            <div className="shop-form" role="region" aria-label="One-time link">
              <p style={{ margin: 0 }}>
                <strong>{shown.kind === "invite" ? "Invite link" : "Password reset link"} for {shown.who}</strong>
              </p>
              <p className="muted" style={{ margin: "4px 0 8px" }}>
                Send it to them yourself (no email is sent). It works once and expires {new Date(shown.expiresAt).toLocaleString()}. It will not be shown again.
              </p>
              <div className="field">
                <label htmlFor="one-time-link" className="sr-only">One-time link</label>
                <input id="one-time-link" readOnly value={shown.url} onFocus={(ev) => ev.currentTarget.select()} />
              </div>
              <div className="pub-actions">
                <button type="button" className="btn btn-primary" onClick={() => copy(shown.url)}>Copy link</button>
                <button type="button" className="btn" onClick={() => setShown(null)}>Done</button>
              </div>
            </div>
          ) : null}

          {msg ? <p role="status" className="muted notice">{msg}</p> : null}

          <div className="table-wrap">
            <table className="table" aria-busy={list.isFetching}>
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
                        disabled={busy}
                        onChange={(ev) => change(u, { role: ev.target.value as Role })}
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
                        <button type="button" className="btn" disabled={busy} onClick={() => startEdit(u)}>Edit</button>
                        {u.status === "invited" ? (
                          <button type="button" className="btn" disabled={busy} onClick={() => newLink(u)}>Invite link</button>
                        ) : u.status === "active" ? (
                          <>
                            <button type="button" className="btn" disabled={busy} onClick={() => newLink(u)}>Reset link</button>
                            <button type="button" className="btn" disabled={busy} onClick={() => change(u, { active: false }, u.name + " was deactivated and signed out.")}>Deactivate</button>
                          </>
                        ) : (
                          <button type="button" className="btn" disabled={busy} onClick={() => change(u, { active: true }, u.name + " was activated.")}>Activate</button>
                        )}
                        {confirmId === u.id ? (
                          <>
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => del(u)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" aria-label={"Remove " + u.name} onClick={() => setConfirmId(u.id)}>Remove</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {list.isPending ? (
                  <tr><td colSpan={5} className="muted empty">Loading users...</td></tr>
                ) : list.isError ? (
                  <tr>
                    <td colSpan={5} className="empty">
                      <span role="alert" className="form-error">{errorText(list.error, "Could not load users.")}</span>{" "}
                      <button type="button" className="btn" onClick={() => list.refetch()}>Try again</button>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={5} className="muted empty">No users match.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {list.data && list.data.pages > 1 ? (
            <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted">Page {list.data.page} of {list.data.pages} ({list.data.total} users)</span>
              <span style={{ display: "inline-flex", gap: 8 }}>
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
                <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </span>
            </div>
          ) : null}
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
                  <span className="badge badge-live">{count ? count.role[r] : "-"}</span>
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
