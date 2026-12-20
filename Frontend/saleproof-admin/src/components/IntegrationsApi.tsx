"use client";

// Integrations on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as Integrations (demo mode), but the values are
// read from /integrations and saved with PUT /integrations/:id. The server encrypts secret fields and never sends them back:
// a saved secret shows as "Saved" and is replaced only when a new value is typed.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { api } from "@/lib/api";
import { CATEGORIES, SERVICES, type Field, type Service } from "@/lib/integrations";
import {
  INTEGRATIONS_KEY,
  INTEGRATIONS_PATH,
  baseDraft,
  hasNewSecret,
  integrationPath,
  isChanged,
  isConfigured,
  filledCount,
  missingRequired,
  putBody,
  statusOf,
  type ApiEntry,
  type Draft,
  type ListRes,
} from "@/lib/integrationsApi";
import { useRole } from "@/lib/permissions";
import { useApiQuery } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function IntegrationsApi() {
  const qc = useQueryClient();
  const canEdit = useRole() === "Owner";
  const list = useApiQuery<ListRes>(INTEGRATIONS_KEY, INTEGRATIONS_PATH, { staleTime: 0 });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [askClear, setAskClear] = useState("");

  if (list.isPending)
    return (
      <div className="card muted" aria-busy="true">
        Loading integrations...
      </div>
    );
  if (list.isError || !list.data) {
    return (
      <div className="card">
        <span role="alert" className="form-error">
          {errorText(list.error, "Could not load the integrations.")}
        </span>{" "}
        <button type="button" className="btn" onClick={() => list.refetch()}>
          Try again
        </button>
      </div>
    );
  }

  const recs = new Map<string, ApiEntry>(list.data.items.map((r) => [r.id, r]));
  const canSaveSecrets = list.data.canSaveSecrets;
  const draftOf = (id: string): Draft => drafts[id] ?? baseDraft(recs.get(id));
  const changedIds = SERVICES.filter((s) => drafts[s.id] && isChanged(s, drafts[s.id], recs.get(s.id))).map((s) => s.id);
  const configured = SERVICES.filter((s) => recs.has(s.id) && isConfigured(s, baseDraft(recs.get(s.id)), recs.get(s.id))).length;
  const enabledCount = SERVICES.filter((s) => recs.get(s.id)?.enabled).length;

  function edit(id: string, fn: (d: Draft) => Draft) {
    setDrafts((all) => ({ ...all, [id]: fn(all[id] ?? baseDraft(recs.get(id))) }));
    setMsg("");
    setErr("");
  }
  const setValue = (id: string, key: string, val: string) => edit(id, (d) => ({ ...d, values: { ...d.values, [key]: val } }));
  const setEnabled = (id: string, on: boolean) => edit(id, (d) => ({ ...d, enabled: on }));

  function discard(ids: string[]) {
    setDrafts((all) => {
      const next = { ...all };
      for (const id of ids) delete next[id];
      return next;
    });
    setMsg("");
    setErr("");
  }

  async function commit(ids: string[]) {
    setBusy(true);
    setMsg("");
    setErr("");
    const problems: string[] = [];
    let saved = 0;
    for (const id of ids) {
      const d = drafts[id];
      const svc = SERVICES.find((x) => x.id === id);
      if (!d || !svc) continue;
      const missing = missingRequired(svc, d, recs.get(id));
      if (d.enabled && missing.length > 0) {
        problems.push(svc.name + " needs: " + missing.join(", "));
        continue;
      }
      if (!canSaveSecrets && hasNewSecret(svc, d)) {
        problems.push(svc.name + ": secrets cannot be saved yet because SECRETS_KEY is not set on the server");
        continue;
      }
      try {
        await api<ApiEntry>(integrationPath(id), { method: "PUT", body: JSON.stringify(putBody(svc, d)) });
        setDrafts((all) => {
          const next = { ...all };
          delete next[id];
          return next;
        });
        saved += 1;
      } catch (e) {
        problems.push(svc.name + ": " + errorText(e, "could not be saved"));
      }
    }
    await qc.invalidateQueries({ queryKey: INTEGRATIONS_KEY });
    const parts: string[] = [];
    if (saved > 0) parts.push(saved + (saved === 1 ? " service saved." : " services saved."));
    if (problems.length > 0) setErr("Not saved: " + problems.join("; ") + ".");
    setMsg(parts.join(" "));
    setBusy(false);
  }

  async function clearService(id: string) {
    setAskClear("");
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      if (recs.has(id)) await api<void>(integrationPath(id), { method: "DELETE" });
      discard([id]);
      await qc.invalidateQueries({ queryKey: INTEGRATIONS_KEY });
      setMsg("Cleared. The saved values were removed.");
    } catch (e) {
      setErr(errorText(e, "Could not clear this service."));
    }
    setBusy(false);
  }

  const q = query.trim().toLowerCase();
  const matches = (s: Service) => (cat === "All" || s.cat === cat) && (!q || (s.name + " " + s.desc + " " + s.cat).toLowerCase().includes(q));

  function control(svc: Service, f: Field, d: Draft) {
    const id = "int-" + svc.id + "-" + f.key;
    const val = d.values[f.key] ?? "";
    const isSet = !!f.secret && !!recs.get(svc.id)?.secretsSet.includes(f.key);
    const rk = svc.id + "." + f.key;
    const revealed = !!shown[rk];
    const flip = () => setShown((s) => ({ ...s, [rk]: !s[rk] }));
    const onText = (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(svc.id, f.key, ev.target.value);
    const place = isSet ? "Saved. Type a new value to replace it." : f.place;
    const eye =
      f.secret && val !== "" ? (
        <button type="button" className="int-eye" onClick={flip} aria-label={(revealed ? "Hide " : "Show ") + f.label}>
          <Icon name={revealed ? "eyeOff" : "eye"} size={18} />
        </button>
      ) : null;

    if (f.kind === "select") {
      return (
        <select id={id} className="select-input" value={val} disabled={!canEdit} onChange={(ev) => setValue(svc.id, f.key, ev.target.value)}>
          <option value="">Choose...</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    }
    if (f.kind === "area") {
      return (
        <div className="int-input">
          <textarea id={id} rows={4} value={val} placeholder={place} disabled={!canEdit} spellCheck={false} onChange={onText} />
        </div>
      );
    }
    return (
      <div className="int-input">
        <input
          id={id}
          name={id}
          type={f.secret && !revealed ? "password" : "text"}
          value={val}
          placeholder={place}
          disabled={!canEdit}
          autoComplete={f.secret ? "new-password" : "off"}
          spellCheck={false}
          onChange={onText}
        />
        {eye}
      </div>
    );
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon">
            <Icon name="key" size={22} />
          </span>
          <div className="stat-value">
            {configured}
            <span className="stat-of"> / {SERVICES.length}</span>
          </div>
          <div className="stat-label">Services configured</div>
        </div>
        <MiniStat label="Turned on" value={String(enabledCount)} icon="toggle" variant="plain" tone="light" />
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
              <option key={c.key} value={c.key}>
                {c.key}
              </option>
            ))}
          </select>
          <div className="spacer" />
          <button type="button" className="btn" disabled={changedIds.length === 0 || busy} onClick={() => discard(changedIds)}>
            Discard
          </button>
          <button type="button" className="btn btn-primary" disabled={changedIds.length === 0 || !canEdit || busy} onClick={() => void commit(changedIds)}>
            <Icon name="check" size={18} /> {busy ? "Saving..." : "Save all"}
          </button>
        </div>
        <p className="muted notice" style={{ margin: "12px 0 0" }}>
          Saved on the server. Keys and tokens are encrypted there and are never shown again: a saved secret shows as &quot;Saved&quot;, and typing a new value
          replaces it. Nothing here is added to the client site.
        </p>
        {!canSaveSecrets ? (
          <p role="alert" className="form-error" style={{ margin: "8px 0 0" }}>
            SECRETS_KEY is not set on the server, so keys and tokens cannot be saved yet. Other fields work.
          </p>
        ) : null}
        {!canEdit ? (
          <p className="muted notice" style={{ margin: "8px 0 0" }}>
            Only Owners can change integrations.
          </p>
        ) : null}
        {err ? (
          <p role="alert" className="form-error" style={{ margin: "8px 0 0" }}>
            {err}
          </p>
        ) : null}
        {msg ? (
          <p role="status" className="muted notice" style={{ margin: "8px 0 0" }}>
            {msg}
          </p>
        ) : null}
      </div>

      <div className="int-groups">
        {CATEGORIES.map((c) => {
          const items = SERVICES.filter((s) => s.cat === c.key && matches(s));
          if (items.length === 0) return null;
          return (
            <div key={c.key} className="card">
              <div className="card-head">
                <div className="feat-head">
                  <span className="card-icon" style={{ marginBottom: 0 }}>
                    <Icon name={c.icon} size={22} />
                  </span>
                  <div>
                    <h3>{c.key}</h3>
                    <span className="muted">{c.desc}</span>
                  </div>
                </div>
              </div>
              <ul className="int-list">
                {items.map((svc) => {
                  const rec = recs.get(svc.id);
                  const d = draftOf(svc.id);
                  const isOpen = !!open[svc.id];
                  const changed = !!drafts[svc.id] && isChanged(svc, drafts[svc.id], rec);
                  const status = statusOf(svc, d, rec);
                  const badge = status === "Configured" ? "badge-published" : filledCount(svc, d, rec) > 0 ? "badge-review" : "badge-muted";
                  const savedAt = rec?.updatedAt ? dayLabel(rec.updatedAt) : "";
                  return (
                    <li key={svc.id} className="int-row">
                      <div className="int-head">
                        <button type="button" className="int-toggle" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [svc.id]: !o[svc.id] }))}>
                          <span className={"int-chev" + (isOpen ? " open" : "")}>
                            <Icon name="chevron" size={18} />
                          </span>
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
                          aria-checked={d.enabled}
                          aria-label={"Turn " + svc.name + " on or off"}
                          className={"switch" + (d.enabled ? " on" : "")}
                          disabled={!canEdit}
                          onClick={() => setEnabled(svc.id, !d.enabled)}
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
                                {control(svc, f, d)}
                              </div>
                            ))}
                          </div>
                          <div className="int-foot">
                            {svc.link ? (
                              <a className="muted" href={svc.link} target="_blank" rel="noreferrer">
                                Open provider page
                              </a>
                            ) : null}
                            <div className="spacer" />
                            {savedAt ? <span className="muted">Saved {savedAt}</span> : null}
                            {askClear === svc.id ? (
                              <>
                                <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void clearService(svc.id)}>
                                  Yes, remove saved values
                                </button>
                                <button type="button" className="btn" autoFocus onClick={() => setAskClear("")}>
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button type="button" className="btn btn-danger" disabled={!canEdit || busy || !rec} onClick={() => setAskClear(svc.id)}>
                                Clear
                              </button>
                            )}
                            <button type="button" className="btn" disabled={!changed || busy} onClick={() => discard([svc.id])}>
                              Discard
                            </button>
                            <button type="button" className="btn btn-primary" disabled={!changed || !canEdit || busy} onClick={() => void commit([svc.id])}>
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
