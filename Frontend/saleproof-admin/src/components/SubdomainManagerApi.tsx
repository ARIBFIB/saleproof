"use client";

// Subdomain Manager on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as SubdomainManager (demo mode, saved in the
// browser), but the list, search, paging and every change go to /shops. The server checks the rules (format, taken names).
// The Data column is read-only here until the Data Manager is connected to the backend.

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import ShopIcon from "@/components/ShopIcon";
import { useEscape } from "@/lib/a11y";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { BASE_DOMAIN, STATUS_BADGE, STATUS_LABEL, checkSub, readShopIcon, slugify, type Shop, type ShopStatus } from "@/lib/shops";
import { cityForApi, checkSubPath, shopsPath, type ShopsTab } from "@/lib/shopsApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { errorText } from "@/lib/usersApi";

const TABS: ShopsTab[] = ["All", "Live", "Pending", "Paused"];
const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,image/gif";

type ApiShop = Shop & { datasetId?: string | null };
type ListRes = {
  items: ApiShop[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  counts: { total: number; live: number; pending: number; paused: number };
};
type ShopRes = { shop: ApiShop };

export default function SubdomainManagerApi() {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ShopsTab>("All");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [sub, setSub] = useState("");
  const [subTouched, setSubTouched] = useState(false);
  const [icon, setIcon] = useState("");
  const [error, setError] = useState("");

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, tab]);

  const list = useApiQuery<ListRes>(keys.shops.list(page, search, tab === "All" ? "" : tab.toLowerCase()), shopsPath(page, search, tab), {
    keepPrevious: true,
    staleTime: 15_000,
  });

  const create = useApiMutation<ShopRes, { name: string; city: string; sub: string; icon: string | null }>("POST", "/shops", { invalidate: [keys.shops.all] });
  const update = useApiMutation<ShopRes, { id: string; name?: string; city?: string; sub?: string; status?: ShopStatus; icon?: string | null }>(
    "PATCH",
    (b) => "/shops/" + b.id,
    { invalidate: [keys.shops.all], toBody: ({ id: _id, ...patch }) => patch },
  );
  const remove = useApiMutation<void, { id: string }>("DELETE", (b) => "/shops/" + b.id, { invalidate: [keys.shops.all] });
  const busy = create.isPending || update.isPending || remove.isPending;

  // Live check while typing: format first (no request), then "taken" from the server.
  const typedSub = useDebounce(sub, 400);
  const formatError = sub.length >= 3 ? checkSub(sub, []) : "";
  const taken = useApiQuery<{ ok: boolean; error: string }>(keys.shops.check(typedSub, editId ?? ""), checkSubPath(typedSub, editId), {
    enabled: formOpen && typedSub.length >= 3 && !checkSub(typedSub, []),
    staleTime: 10_000,
  });
  const subHint = formatError || (taken.data && !taken.data.ok && typedSub === sub ? taken.data.error : "");

  const rows = list.data?.items ?? [];
  const counts = list.data?.counts;

  function onName(value: string) {
    setName(value);
    if (!subTouched && !editId) setSub(slugify(value));
    setError("");
  }

  function onSub(value: string) {
    setSubTouched(true);
    setSub(value.toLowerCase().replace(/\s+/g, "-"));
    setError("");
  }

  function closeForm() {
    setEditId(null);
    setFormOpen(false);
    setName("");
    setCity("");
    setSub("");
    setSubTouched(false);
    setIcon("");
    setError("");
  }

  function startEdit(s: ApiShop) {
    setEditId(s.id);
    setName(s.name);
    setCity(s.city === "-" ? "" : s.city);
    setSub(s.sub);
    setSubTouched(true);
    setIcon(s.icon ?? "");
    setError("");
    setMsg("");
    setConfirmId(null);
    setFormOpen(true);
  }

  async function onFormIcon(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    try {
      setIcon(await readShopIcon(file));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this image.");
    }
  }

  async function onRowIcon(shop: ApiShop, ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const data = await readShopIcon(file);
      await update.mutateAsync({ id: shop.id, icon: data });
      setMsg("Icon updated for " + shop.name + ".");
    } catch (e) {
      setMsg(errorText(e, "Could not update the icon."));
    }
  }

  async function removeIcon(shop: ApiShop) {
    try {
      await update.mutateAsync({ id: shop.id, icon: null });
      setMsg("Icon removed from " + shop.name + ".");
    } catch (e) {
      setMsg(errorText(e, "Could not remove the icon."));
    }
  }

  async function save() {
    if (name.trim().length < 2) {
      setError("Enter the shop name.");
      return;
    }
    const bad = checkSub(sub, []);
    if (bad) {
      setError(bad);
      return;
    }
    try {
      if (editId) {
        const cur = rows.find((s) => s.id === editId);
        await update.mutateAsync({ id: editId, name: name.trim(), city: cityForApi(city), sub, icon: icon || null });
        const subChanged = cur !== undefined && cur.sub !== sub;
        setMsg(name.trim() + " was updated." + (subChanged ? " The address changed: it is now " + sub + "." + BASE_DOMAIN + "." : ""));
      } else {
        await create.mutateAsync({ name: name.trim(), city: cityForApi(city), sub, icon: icon || null });
        setMsg(sub + "." + BASE_DOMAIN + " was added as Pending. Then click Go live.");
      }
      closeForm();
    } catch (e) {
      setError(errorText(e, "Could not save this shop."));
    }
  }

  async function setStatus(s: ApiShop, status: ShopStatus) {
    try {
      await update.mutateAsync({ id: s.id, status });
      setMsg(s.name + " is now " + STATUS_LABEL[status] + ".");
    } catch (e) {
      setMsg(errorText(e, "Could not change the status."));
    }
  }

  async function removeShop(s: ApiShop) {
    try {
      await remove.mutateAsync({ id: s.id });
      setConfirmId(null);
      setMsg("Shop removed.");
    } catch (e) {
      setMsg(errorText(e, "Could not remove this shop."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-blue">
          <span className="stat-icon"><Icon name="store" size={22} /></span>
          <div className="stat-value">{counts ? counts.total : "-"}</div>
          <div className="stat-label">Total shops</div>
        </div>
        <MiniStat label="Live subdomains" value={counts ? String(counts.live) : "-"} icon="globe" variant="plain" tone="light" />
        <MiniStat label="Pending or paused" value={counts ? String(counts.pending + counts.paused) : "-"} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar">
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              placeholder="Search shop, subdomain or city..."
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
            />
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
            <Icon name="plus" size={18} /> {formOpen ? "Close" : "Add shop"}
          </button>
        </div>

        {formOpen ? (
          <div className="shop-form">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="shop-name">Shop name</label>
                <input id="shop-name" value={name} onChange={(ev) => onName(ev.target.value)} placeholder="Ali Traders" />
              </div>
              <div className="field">
                <label htmlFor="shop-city">City</label>
                <input id="shop-city" value={city} onChange={(ev) => setCity(ev.target.value)} placeholder="Rawalpindi" />
              </div>
              <div className="field">
                <label htmlFor="shop-sub">Subdomain</label>
                <input id="shop-sub" value={sub} onChange={(ev) => onSub(ev.target.value)} placeholder="ali-traders" />
              </div>
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <span className="field-label">Shop icon (optional)</span>
              <div className="icon-field">
                <ShopIcon name={name || "?"} icon={icon || undefined} size="lg" />
                <label className="btn icon-upload">
                  <Icon name="image" size={18} /> {icon ? "Change icon" : "Upload icon"}
                  <input type="file" accept={ACCEPT} className="sr-only" onChange={onFormIcon} />
                </label>
                {icon ? <button type="button" className="btn" onClick={() => setIcon("")}>Remove</button> : null}
                <span className="muted">PNG, JPG, SVG or WebP, under 3 MB. It is cropped to a square.</span>
              </div>
            </div>

            <p className="url-preview">
              <Icon name="globe" size={16} /> https://<strong>{sub || "your-shop"}</strong>.{BASE_DOMAIN}
            </p>
            {subHint ? <p className="muted notice">{subHint}</p> : null}
            {error ? <p role="alert" className="form-error">{error}</p> : null}
            <div className="pub-actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
                <Icon name="check" size={18} /> {editId ? "Save changes" : "Create shop"}
              </button>
              <button type="button" className="btn" onClick={closeForm}>Cancel</button>
            </div>
          </div>
        ) : null}

        {msg ? <p role="status" className="muted notice">{msg}</p> : null}

        <div className="table-wrap">
          <table className="table" aria-busy={list.isFetching}>
            <thead>
              <tr>
                <th>Shop</th>
                <th>Address</th>
                <th>Data</th>
                <th>Status</th>
                <th>Created</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="shop-cell">
                      <ShopIcon name={s.name} icon={s.icon} />
                      <div className="pop-body">
                        <strong>{s.name}</strong>
                        <span className="muted">{s.city}</span>
                      </div>
                    </div>
                  </td>
                  <td><span className="key-chip">{s.sub}.{BASE_DOMAIN}</span></td>
                  <td><span className="muted">{s.datasetId ? "Data set linked" : "No data"}</span></td>
                  <td><span className={"badge " + STATUS_BADGE[s.status]}>{STATUS_LABEL[s.status]}</span></td>
                  <td>{s.created}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn" disabled={busy} onClick={() => startEdit(s)}>Edit</button>
                      <label className="btn icon-upload" title={s.icon ? "Change icon" : "Add icon"}>
                        <Icon name="image" size={16} /> Icon
                        <input
                          type="file"
                          accept={ACCEPT}
                          className="sr-only"
                          aria-label={(s.icon ? "Change icon for " : "Add icon for ") + s.name}
                          onChange={(ev) => onRowIcon(s, ev)}
                        />
                      </label>
                      {s.icon ? (
                        <button type="button" className="btn" disabled={busy} aria-label={"Remove icon of " + s.name} onClick={() => removeIcon(s)}>
                          No icon
                        </button>
                      ) : null}
                      {s.status === "live" ? (
                        <button type="button" className="btn" disabled={busy} onClick={() => setStatus(s, "paused")}>Pause</button>
                      ) : (
                        <button type="button" className="btn" disabled={busy} onClick={() => setStatus(s, "live")}>
                          {s.status === "pending" ? "Go live" : "Resume"}
                        </button>
                      )}
                      {confirmId === s.id ? (
                        <>
                          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => removeShop(s)}>Delete</button>
                          <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                        </>
                      ) : (
                        <button type="button" className="btn" aria-label={"Remove " + s.name} onClick={() => setConfirmId(s.id)}>Remove</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {list.isPending ? (
                <tr><td colSpan={6} className="muted empty">Loading shops...</td></tr>
              ) : list.isError ? (
                <tr>
                  <td colSpan={6} className="empty">
                    <span role="alert" className="form-error">{errorText(list.error, "Could not load shops.")}</span>{" "}
                    <button type="button" className="btn" onClick={() => list.refetch()}>Try again</button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="muted empty">No shops match.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {list.data && list.data.pages > 1 ? (
          <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <span className="muted">Page {list.data.page} of {list.data.pages} ({list.data.total} shops)</span>
            <span style={{ display: "inline-flex", gap: 8 }}>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
              <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}