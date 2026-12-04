"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { CONTENT, SECTIONS, type Entry } from "@/lib/content";
import { loadLiveContent } from "@/lib/live";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";

type Pair = { en: string; ur: string };
type Edits = Record<string, Pair>;

const KEY = "sp-admin-content-draft";

export default function ContentEditor() {
  const [edits, setEdits] = useState<Edits>({});
  const [live, setLive] = useState<Edits>({});
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("All");
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);

  useEffect(() => {
    setLive(loadLiveContent());
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setEdits(JSON.parse(raw) as Edits);
    } catch {
      /* no saved draft */
    }
  }, []);

  const base = (e: Entry): Pair => live[e.key] ?? { en: e.en, ur: e.ur };
  const current = (e: Entry): Pair => edits[e.key] ?? base(e);
  const isChanged = (e: Entry): boolean => {
    const c = edits[e.key];
    const b = base(e);
    return !!c && (c.en !== b.en || c.ur !== b.ur);
  };

  function update(e: Entry, patch: Partial<Pair>) {
    setEdits((prev) => ({ ...prev, [e.key]: { ...(prev[e.key] ?? base(e)), ...patch } }));
    setMsg("");
    setDirty(true);
  }

  const changedCount = CONTENT.filter(isChanged).length;
  const missingUr = CONTENT.filter((e) => current(e).ur.trim() === "").length;

  const q = query.trim().toLowerCase();
  const rows = CONTENT.filter((e) => {
    if (section !== "All" && e.section !== section) return false;
    if (!q) return true;
    const c = current(e);
    return e.key.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.ur.includes(query.trim());
  });

  function save() {
    const out: Edits = {};
    for (const e of CONTENT) {
      const c = edits[e.key];
      if (c && isChanged(e)) out[e.key] = c;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(out));
      setEdits(out);
      setEditing(null);
      setDirty(false);
      setMsg("Draft saved on this device (" + Object.keys(out).length + " changes). Publishing will be connected to the backend later.");
    } catch {
      setMsg("Could not save (storage blocked or full).");
    }
  }

  function discard() {
    setEdits({});
    setEditing(null);
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setDirty(false);
    setMsg("Changes discarded.");
  }

  return (
    <div className="card">
      <div className="content-toolbar">
        <label className="search content-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search key, English or Urdu..."
            value={query}
            onChange={(ev) => setQuery(ev.target.value)}
          />
        </label>
        <div className="tabs">
          {SECTIONS.map((s) => (
            <button key={s} type="button" className={"tab" + (section === s ? " active" : "")} onClick={() => setSection(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <span className="muted" style={{ fontSize: 13 }}>
          {changedCount} changed &middot; {missingUr} Urdu missing
        </span>
        <button type="button" className="btn" disabled={changedCount === 0} onClick={() => setAsk(true)}>Discard</button>
<ConfirmDialog open={ask} danger title="Discard text changes?" message="Unsaved edits and the saved text draft will be removed." confirmLabel="Discard" onCancel={() => setAsk(false)} onConfirm={() => { setAsk(false); discard(); }} />
        <button type="button" className="btn btn-primary" disabled={changedCount === 0} onClick={save}>
          <Icon name="check" size={18} /> Save draft
        </button>
      </div>

      {msg ? <p role="status" className="muted notice">{msg}</p> : null}

      <div className="table-wrap">
        <table className="table content-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>English</th>
              <th>Urdu</th>
              <th>Status</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const c = current(e);
              const open = editing === e.key;
              const changed = isChanged(e);
              return (
                <tr key={e.key} className={changed ? "row-changed" : ""}>
                  <td><span className="key-chip">{e.key}</span></td>
                  <td className="col-text">
                    {open ? (
                      <textarea className="cell-input" value={c.en} onChange={(ev) => update(e, { en: ev.target.value })} />
                    ) : (
                      c.en
                    )}
                  </td>
                  <td className="col-text">
                    {open ? (
                      <textarea className="cell-input urdu" dir="rtl" value={c.ur} onChange={(ev) => update(e, { ur: ev.target.value })} />
                    ) : c.ur.trim() === "" ? (
                      <span className="muted">-</span>
                    ) : (
                      <span className="urdu">{c.ur}</span>
                    )}
                  </td>
                  <td>
                    {changed ? (
                      <span className="badge badge-draft">Changed</span>
                    ) : c.ur.trim() === "" ? (
                      <span className="badge badge-review">Urdu missing</span>
                    ) : (
                      <span className="badge badge-published">Published</span>
                    )}
                  </td>
                  <td>
                    <button type="button" className="btn" onClick={() => setEditing(open ? null : e.key)}>
                      {open ? "Done" : "Edit"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted empty">No texts match your search.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}