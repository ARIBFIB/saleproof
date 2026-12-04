"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { normalizeRole } from "@/lib/permissions";
import { getSession } from "@/lib/session";
import {
  CATEGORIES,
  SERVICES,
  clean,
  emptyEntry,
  filledCount,
  isConfigured,
  loadStore,
  mask,
  missingRequired,
  saveStore,
  type Entry,
  type Field,
  type Service,
  type Store,
} from "@/lib/integrations";

function same(a: Entry, b: Entry): boolean {
  return a.enabled === b.enabled && JSON.stringify(clean(a.values)) === JSON.stringify(clean(b.values));
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Integrations() {
  const [store, setStore] = useState<Store>({});
  const [drafts, setDrafts] = useState<Store>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [msg, setMsg] = useState("");
  const [canEdit, setCanEdit] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setStore(loadStore());
    setCanEdit(normalizeRole(getSession()?.role) === "Owner");
    setReady(true);
  }, []);

  const entryOf = (id: string): Entry => drafts[id] ?? store[id] ?? emptyEntry();
  const isChanged = (id: string): boolean => !!drafts[id] && !same(drafts[id], store[id] ?? emptyEntry());
  const changedIds = SERVICES.filter((s) => isChanged(s.id)).map((s) => s.id);

  const configured = SERVICES.filter((s) => store[s.id] && isConfigured(s, store[s.id])).length;
  const enabled = SERVICES.filter((s) => store[s.id]?.enabled).length;

  function setValue(id: string, key: string, val: string) {
    setDrafts((d) => {
      const base = d[id] ?? store[id] ?? emptyEntry();
      return { ...d, [id]: { ...base, values: { ...base.values, [key]: val } } };
    });
    setMsg("");
  }

  function setEnabled(id: string, on: boolean) {
    setDrafts((d) => {
      const base = d[id] ?? store[id] ?? emptyEntry();
      return { ...d, [id]: { ...base, enabled: on } };
    });
    setMsg("");
  }

  function commit(ids: string[]) {
    const nextStore: Store = { ...store };
    const nextDrafts: Store = { ...drafts };
    const problems: string[] = [];
    let saved = 0;
    for (const id of ids) {
      const d = drafts[id];
      const svc = SERVICES.find((x) => x.id === id);
      if (!d || !svc) continue;
      const missing = missingRequired(svc, d);
      if (d.enabled && missing.length > 0) {
        problems.push(svc.name + " needs: " + missing.join(", "));
        continue;
      }
      nextStore[id] = { enabled: d.enabled, values: clean(d.values), updated: new Date().toISOString() };
      delete nextDrafts[id];
      saved += 1;
    }
    setStore(nextStore);
    setDrafts(nextDrafts);
    const ok = saved === 0 ? true : saveStore(nextStore);
    const parts: string[] = [];
    if (saved > 0) parts.push(ok ? saved + (saved === 1 ? " service saved." : " services saved.") : "Saved for this session only (storage blocked or full).");
    if (problems.length > 0) parts.push("Not saved, turned on but incomplete: " + problems.join("; ") + ".");
    setMsg(parts.join(" "));
  }

  function discard(ids: string[]) {
    setDrafts((d) => {
      const next = { ...d };
      for (const id of ids) delete next[id];
      return next;
    });
    setMsg("");
  }

  function clearService(id: string) {
    setDrafts((d) => ({ ...d, [id]: emptyEntry() }));
    setMsg("Cleared. Press Save to remove the saved values.");
  }

  function backup() {
    try {
      const blob = new Blob([JSON.stringify(store, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "integrations-backup.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg("Downloaded integrations-backup.json. It contains your secrets: keep it private.");
    } catch {
      setMsg("Could not create the file in this browser.");
    }
  }

  const q = query.trim().toLowerCase();
  const matches = (s: Service) =>
    (cat === "All" || s.cat === cat) && (!q || (s.name + " " + s.desc + " " + s.cat).toLowerCase().includes(q));

  function control(svc: Service, f: Field, e: Entry) {
    const id = "int-" + svc.id + "-" + f.key;
    const val = e.values[f.key] ?? "";
    const rk = svc.id + "." + f.key;
    const revealed = !!shown[rk] && canEdit;
    const flip = () => setShown((s) => ({ ...s, [rk]: !s[rk] }));
    const onText = (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(svc.id, f.key, ev.target.value);
    const eye = canEdit ? (
      <button type="button" className="int-eye" onClick={flip} aria-label={(revealed ? "Hide " : "Show ") + f.label}>
        <Icon name={revealed ? "eyeOff" : "eye"} size={18} />
      </button>
    ) : null;

    if (f.kind === "select") {
      return (
        <select id={id} className="select-input" value={val} disabled={!canEdit} onChange={(ev) => setValue(svc.id, f.key, ev.target.value)}>
          <option value="">Choose...</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      );
    }
    if (f.kind === "area") {
      if (f.secret && val !== "" && !revealed) {
        return (
          <div className="int-input">
            <input id={id} type="password" readOnly value={canEdit ? val : mask(val)} autoComplete="new-password" />
            {eye}
          </div>
        );
      }
      return (
        <div className="int-input">
          <textarea id={id} rows={4} value={val} placeholder={f.place} disabled={!canEdit} spellCheck={false} onChange={onText} />
          {f.secret && val !== "" ? eye : null}
        </div>
      );
    }
    if (f.secret) {
      return (
        <div className="int-input">
          <input
            id={id}
            name={id}
            type={revealed ? "text" : "password"}
            value={canEdit ? val : val ? mask(val) : ""}
            placeholder={f.place}
            disabled={!canEdit}
            autoComplete="new-password"
            spellCheck={false}
            onChange={onText}
          />
          {eye}
        </div>
      );
    }
    return <input id={id} name={id} value={val} placeholder={f.place} disabled={!canEdit} autoComplete="off" spellCheck={false} onChange={onText} />;
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="key" size={22} /></span>
          <div className="stat-value">{configured}<span className="stat-of"> / {SERVICES.length}</span></div>
          <div className="stat-label">Services configured</div>
        </div>
        <MiniStat label="Turned on" value={String(enabled)} icon="toggle" variant="plain" tone="light" />
        <MiniStat label="Unsaved changes" value={String(changedIds.length)} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar" style={{ marginBottom: 0 }}>
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search services..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </label>
          <select className="select-input select-sm" value={cat} onChange={(ev) => setCat(ev.target.value)} aria-label="Category">
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{c.key}</option>
            ))}
          </select>
          <div className="spacer" />
          <button type="button" className="btn" disabled={!canEdit} onClick={backup}>Download backup</button>
          <button type="button" className="btn" disabled={changedIds.length === 0} onClick={() => discard(changedIds)}>Discard</button>
          <button type="button" className="btn btn-primary" disabled={changedIds.length === 0 || !canEdit} onClick={() => commit(changedIds)}>
            <Icon name="check" size={18} /> Save all
          </button>
        </div>
        <p className="muted notice" style={{ margin: "12px 0 0" }}>
          Demo storage: settings are kept in this browser only. Secret values (keys and tokens) are kept only until you close this tab, so enter them again next time. They are never added to site-data.json and never sent to the client site.
          When the backend is ready they will be sent to it instead.
        </p>
        {ready && !canEdit ? (
          <p className="muted notice" style={{ margin: "8px 0 0" }}>
            Only Owners can change integrations. You can see which services are set up, but secret values stay hidden.
          </p>
        ) : null}
        {msg ? <p role="status" className="muted notice" style={{ margin: "8px 0 0" }}>{msg}</p> : null}
      </div>

      <div className="int-groups">
        {CATEGORIES.map((c) => {
          const items = SERVICES.filter((s) => s.cat === c.key && matches(s));
          if (items.length === 0) return null;
          return (
            <div key={c.key} className="card">
              <div className="card-head">
                <div className="feat-head">
                  <span className="card-icon" style={{ marginBottom: 0 }}><Icon name={c.icon} size={22} /></span>
                  <div>
                    <h3>{c.key}</h3>
                    <span className="muted">{c.desc}</span>
                  </div>
                </div>
              </div>
              <ul className="int-list">
                {items.map((svc) => {
                  const e = entryOf(svc.id);
                  const isOpen = !!open[svc.id];
                  const changed = isChanged(svc.id);
                  const n = filledCount(svc, e);
                  const status = isConfigured(svc, e) ? "Configured" : n > 0 ? "Partly filled" : "Not set";
                  const badge = status === "Configured" ? "badge-published" : n > 0 ? "badge-review" : "badge-muted";
                  const savedAt = store[svc.id]?.updated ? dayLabel(store[svc.id].updated) : "";
                  return (
                    <li key={svc.id} className="int-row">
                      <div className="int-head">
                        <button
                          type="button"
                          className="int-toggle"
                          aria-expanded={isOpen}
                          onClick={() => setOpen((o) => ({ ...o, [svc.id]: !o[svc.id] }))}
                        >
                          <span className={"int-chev" + (isOpen ? " open" : "")}><Icon name="chevron" size={18} /></span>
                          <span className="feat-text">
                            <strong>{svc.name}</strong>
                            <span className="muted">{svc.desc}</span>
                          </span>
                        </button>
                        {changed ? <span className="badge badge-draft">Unsaved</span> : null}
                        <span className={"badge " + badge}>{status}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={e.enabled}
                          aria-label={"Turn " + svc.name + " on or off"}
                          className={"switch" + (e.enabled ? " on" : "")}
                          disabled={!canEdit}
                          onClick={() => setEnabled(svc.id, !e.enabled)}
                        >
                          <span className="knob" />
                        </button>
                      </div>

                      {isOpen ? (
                        <div className="int-body">
                          {svc.note ? <p className="muted int-note">{svc.note}</p> : null}
                          <div className="form-grid">
                            {svc.fields.map((f) => (
                              <div key={f.key} className="field">
                                <label htmlFor={"int-" + svc.id + "-" + f.key}>
                                  {f.label}
                                  {f.optional ? <span className="muted"> (optional)</span> : null}
                                </label>
                                {control(svc, f, e)}
                              </div>
                            ))}
                          </div>
                          <div className="int-foot">
                            {svc.link ? (
                              <a className="muted" href={svc.link} target="_blank" rel="noreferrer">Open provider page</a>
                            ) : null}
                            <div className="spacer" />
                            {savedAt ? <span className="muted">Saved {savedAt}</span> : null}
                            <button type="button" className="btn btn-danger" disabled={!canEdit} onClick={() => clearService(svc.id)}>Clear</button>
                            <button type="button" className="btn" disabled={!changed} onClick={() => discard([svc.id])}>Discard</button>
                            <button type="button" className="btn btn-primary" disabled={!changed || !canEdit} onClick={() => commit([svc.id])}>
                              <Icon name="check" size={18} /> Save
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {SERVICES.every((s) => !matches(s)) ? <p className="muted empty">No services match.</p> : null}
    </>
  );
}