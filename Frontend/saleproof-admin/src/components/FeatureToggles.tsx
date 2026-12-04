"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import MiniStat from "@/components/MiniStat";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";
import { FEATURES, GROUPS, defaults, loadDraft, loadLive, removeDraft, saveDraft } from "@/lib/features";

export default function FeatureToggles() {
  const [live, setLive] = useState<Record<string, boolean>>(defaults());
  const [values, setValues] = useState<Record<string, boolean>>(defaults());
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);

  useEffect(() => {
    const l = loadLive();
    setLive(l);
    setValues({ ...l, ...loadDraft() });
  }, []);

  const changed = FEATURES.filter((f) => values[f.key] !== live[f.key]);
  const onCount = FEATURES.filter((f) => values[f.key]).length;
  const adsOn = FEATURES.filter((f) => f.group === "Ad slots" && values[f.key]).length;

  function toggle(key: string) {
    setValues((v) => ({ ...v, [key]: !v[key] }));
    setMsg("");
    setDirty(true);
  }

  function save() {
    const diffs: Record<string, boolean> = {};
    for (const f of changed) diffs[f.key] = values[f.key];
    if (changed.length === 0) removeDraft();
    else if (!saveDraft(diffs)) {
      setMsg("Could not save (storage blocked or full).");
      return;
    }
    setDirty(false);
    setMsg("Draft saved. Open Publish Center to make these changes live.");
  }

  function discard() {
    setValues(live);
    removeDraft();
    setDirty(false);
    setMsg("Changes discarded.");
  }

  const q = query.trim().toLowerCase();

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="toggle" size={22} /></span>
          <div className="stat-value">{onCount}<span className="stat-of"> / {FEATURES.length}</span></div>
          <div className="stat-label">Features turned on</div>
        </div>
        <MiniStat label="Unsaved or draft changes" value={String(changed.length)} icon="clock" variant="plain" tone="light" />
        <MiniStat label="Ad slots on" value={String(adsOn)} icon="image" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="content-toolbar" style={{ marginBottom: 0 }}>
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search features..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </label>
          <div className="spacer" />
          <span className="muted" style={{ fontSize: 13 }}>{changed.length} changed</span>
          <button type="button" className="btn" disabled={changed.length === 0} onClick={() => setAsk(true)}>Discard</button>
<ConfirmDialog open={ask} danger title="Discard feature changes?" message="Unsaved switches and the saved feature draft will be removed." confirmLabel="Discard" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); discard(); }} />
          <button type="button" className="btn btn-primary" disabled={changed.length === 0} onClick={save}>
            <Icon name="check" size={18} /> Save draft
          </button>
        </div>
        {msg ? <p role="status" className="muted notice" style={{ margin: "12px 0 0" }}>{msg}</p> : null}
      </div>

      <div className="feat-groups">
        {GROUPS.map((g) => {
          const items = FEATURES.filter(
            (f) => f.group === g.key && (!q || f.label.toLowerCase().includes(q) || f.desc.toLowerCase().includes(q))
          );
          if (items.length === 0) return null;
          return (
            <div key={g.key} className="card">
              <div className="card-head">
                <div className="feat-head">
                  <span className="card-icon" style={{ marginBottom: 0 }}><Icon name={g.icon} size={22} /></span>
                  <div>
                    <h3>{g.key}</h3>
                    <span className="muted">{g.desc}</span>
                  </div>
                </div>
              </div>
              <ul className="feat-list">
                {items.map((f) => {
                  const on = !!values[f.key];
                  const isChanged = values[f.key] !== live[f.key];
                  return (
                    <li key={f.key} className="feat-row">
                      <div className="feat-text">
                        <strong>{f.label}</strong>
                        <span className="muted">{f.desc}</span>
                      </div>
                      {isChanged ? <span className="badge badge-draft">Changed</span> : null}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={f.label}
                        className={"switch" + (on ? " on" : "")}
                        onClick={() => toggle(f.key)}
                      >
                        <span className="knob" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {q && FEATURES.every((f) => !f.label.toLowerCase().includes(q) && !f.desc.toLowerCase().includes(q)) ? (
        <p className="muted empty">No features match.</p>
      ) : null}
    </>
  );
}