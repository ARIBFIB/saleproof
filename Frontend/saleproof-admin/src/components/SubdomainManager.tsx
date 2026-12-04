"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ShopIcon from "@/components/ShopIcon";
import { useEscape } from "@/lib/a11y";
import MiniStat from "@/components/MiniStat";
import { PAGES, loadAssign, saveAssign } from "@/lib/assign";
import { LAYOUTS, loadDatasets, type Dataset } from "@/lib/datasets";
import {
  BASE_DOMAIN,
  STATUS_BADGE,
  STATUS_LABEL,
  checkSub,
  dateLabel,
  loadShops,
  readShopIcon,
  saveShops,
  slugify,
  type Shop,
  type ShopStatus,
} from "@/lib/shops";

const TABS = ["All", "Live", "Pending", "Paused"] as const;
type Tab = (typeof TABS)[number];

const ACCEPT = "image/png,image/jpeg,image/webp,image/svg+xml,image/gif";

export default function SubdomainManager() {
  const [shops, setShops] = useState<Shop[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [sub, setSub] = useState("");
  const [subTouched, setSubTouched] = useState(false);
  const [icon, setIcon] = useState("");
  const [error, setError] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    setShops(loadShops());
    setDatasets(loadDatasets());
    setAssign(loadAssign());
    setReady(true);
  }, []);

  function persist(next: Shop[]) {
    setShops(next);
    if (!saveShops(next)) setMsg("Saved for this session only (storage blocked or full).");
  }

  function setData(shopId: string, dataId: string) {
    const next = { ...assign };
    if (dataId === "") delete next[shopId];
    else next[shopId] = dataId;
    saveAssign(next);
    setAssign(next);
    setMsg("");
  }

  function onName(value: string) {
    setName(value);
    if (!subTouched) setSub(slugify(value));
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

  // Icon chosen in the "Add shop" form.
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

  // Icon chosen for a shop that already exists.
  async function onRowIcon(shop: Shop, ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    try {
      const data = await readShopIcon(file);
      persist(shops.map((s) => (s.id === shop.id ? { ...s, icon: data } : s)));
      setMsg("Icon updated for " + shop.name + ".");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not read this image.");
    }
  }

  function removeIcon(shop: Shop) {
    persist(shops.map((s) => (s.id === shop.id ? { ...s, icon: undefined } : s)));
    setMsg("Icon removed from " + shop.name + ".");
  }

  function addShop() {
    if (name.trim().length < 2) {
      setError("Enter the shop name.");
      return;
    }
    const err = checkSub(sub, editId ? shops.filter((s) => s.id !== editId) : shops);
    if (err) {
      setError(err);
      return;
    }
    if (editId) {
      const cur = shops.find((s) => s.id === editId);
      if (cur) {
        const subChanged = cur.sub !== sub;
        persist(shops.map((s) => (s.id === editId ? { ...s, name: name.trim(), city: city.trim() || "-", sub, icon: icon || undefined } : s)));
        setMsg(name.trim() + " was updated." + (subChanged ? " The address changed: use Export site data again so the client site gets " + sub + "." + BASE_DOMAIN + "." : ""));
        closeForm();
        return;
      }
    }
    const shop: Shop = {
      id: "s" + Date.now(),
      name: name.trim(),
      city: city.trim() || "-",
      sub,
      status: "pending",
      created: dateLabel(),
      ...(icon ? { icon } : {}),
    };
    persist([shop, ...shops]);
    setMsg(sub + "." + BASE_DOMAIN + " was added as Pending. Pick its data, then click Go live.");
    closeForm();
  }

  function startEdit(s: Shop) {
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

  function setStatus(id: string, status: ShopStatus) {
    persist(shops.map((s) => (s.id === id ? { ...s, status } : s)));
    setMsg("");
  }

  function remove(id: string) {
    persist(shops.filter((s) => s.id !== id));
    if (assign[id]) setData(id, "");
    setConfirmId(null);
    setMsg("Shop removed.");
  }

  const count = (st: ShopStatus) => shops.filter((s) => s.status === st).length;
  const q = query.trim().toLowerCase();
  const rows = shops.filter((s) => {
    if (tab !== "All" && STATUS_LABEL[s.status] !== tab) return false;
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.sub.includes(q) || s.city.toLowerCase().includes(q);
  });

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-blue">
          <span className="stat-icon"><Icon name="store" size={22} /></span>
          <div className="stat-value">{shops.length}</div>
          <div className="stat-label">Total shops</div>
        </div>
        <MiniStat label="Live subdomains" value={String(count("live"))} icon="globe" variant="plain" tone="light" />
        <MiniStat
          label="Pending or paused"
          value={String(count("pending") + count("paused"))}
          icon="clock"
          variant="plain"
          tone="dark"
        />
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
                {icon ? (
                  <button type="button" className="btn" onClick={() => setIcon("")}>Remove</button>
                ) : null}
                <span className="muted">PNG, JPG, SVG or WebP, under 3 MB. It is cropped to a square.</span>
              </div>
            </div>

            <p className="url-preview">
              <Icon name="globe" size={16} /> https://<strong>{sub || "your-shop"}</strong>.{BASE_DOMAIN}
            </p>
            {error ? <p role="alert" className="form-error">{error}</p> : null}
            <div className="pub-actions">
              <button type="button" className="btn btn-primary" onClick={addShop}>
                <Icon name="check" size={18} /> {editId ? "Save changes" : "Create shop"}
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
                <th>Shop</th>
                <th>Address</th>
                <th>Data &amp; pages</th>
                <th>Status</th>
                <th>Created</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const ds = datasets.find((d) => d.id === assign[s.id]);
                return (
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
                    <td>
                      <select
                        className="select-input select-sm"
                        value={ds ? ds.id : ""}
                        onChange={(ev) => setData(s.id, ev.target.value)}
                        aria-label={"Data for " + s.name}
                      >
                        <option value="">No data</option>
                        {datasets.map((d) => (
                          <option key={d.id} value={d.id}>{d.name} ({LAYOUTS[d.layout].label})</option>
                        ))}
                      </select>
                      {ds ? <div className="muted pages-line">Pages: {PAGES[ds.layout].join(", ")}</div> : null}
                    </td>
                    <td><span className={"badge " + STATUS_BADGE[s.status]}>{STATUS_LABEL[s.status]}</span></td>
                    <td>{s.created}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn" onClick={() => startEdit(s)}>Edit</button>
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
                          <button type="button" className="btn" aria-label={"Remove icon of " + s.name} onClick={() => removeIcon(s)}>
                            No icon
                          </button>
                        ) : null}
                        {s.status === "live" ? (
                          <button type="button" className="btn" onClick={() => setStatus(s.id, "paused")}>Pause</button>
                        ) : (
                          <button type="button" className="btn" onClick={() => setStatus(s.id, "live")}>
                            {s.status === "pending" ? "Go live" : "Resume"}
                          </button>
                        )}
                        {confirmId === s.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => remove(s.id)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" aria-label={"Remove " + s.name} onClick={() => setConfirmId(s.id)}>Remove</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {ready && rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted empty">No shops match.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {ready && datasets.length === 0 ? (
          <p className="muted notice" style={{ marginTop: 14 }}>
            No saved data yet. Upload a JSON file in Data Manager and it will appear in the Data column.
          </p>
        ) : null}
      </div>
    </>
  );
}