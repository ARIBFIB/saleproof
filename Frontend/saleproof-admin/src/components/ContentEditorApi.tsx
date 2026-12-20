"use client";

// Content Manager on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as ContentEditor (demo mode, saved in the browser),
// but the live texts and the draft come from /content, and Save draft / Discard go to /content/draft.
// A saved draft waits in Publish Center until it is published.

import { useEffect, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Icon from "@/components/Icon";
import { CONTENT, SECTIONS, type Entry } from "@/lib/content";
import { changedEntries, type Pair } from "@/lib/contentApi";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useUnsavedChanges } from "@/lib/useUnsavedChanges";
import { errorText } from "@/lib/usersApi";

type Edits = Record<string, Pair>;
type ContentRes = { draft: Edits; live: Edits; hasDraft: boolean; liveUpdatedAt: string | null };

export default function ContentEditorApi() {
  const [edits, setEdits] = useState<Edits>({});
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("All");
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [ask, setAsk] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);

  const content = useApiQuery<ContentRes>(keys.content, "/content", { staleTime: 10_000 });
  const saveDraft = useApiMutation<ContentRes, { entries: Edits }>("PUT", "/content/draft", { invalidate: [keys.content, keys.publish.all] });
  const dropDraft = useApiMutation<ContentRes, void>("DELETE", "/content/draft", { invalidate: [keys.content, keys.publish.all] });
  const busy = saveDraft.isPending || dropDraft.isPending;

  const live = content.data?.live ?? {};

  // Start from the draft that is saved on the server. Unsaved typing is never replaced.
  useEffect(() => {
    if (content.data && !dirty) setEdits(content.data.draft);
  }, [content.data, dirty]);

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

  async function save() {
    const entries = changedEntries(CONTENT.map((e) => e.key), edits, (k) => base(CONTENT.find((e) => e.key === k) as Entry));
    try {
      const res = await saveDraft.mutateAsync({ entries });
      setEdits(res.draft);
      setEditing(null);
      setDirty(false);
      setMsg("Draft saved (" + Object.keys(entries).length + " changes). Open Publish Center to put it live.");
    } catch (err) {
      setMsg(errorText(err, "Could not save the draft."));
    }
  }

  async function discard() {
    try {
      await dropDraft.mutateAsync();
      setEdits({});
      setEditing(null);
      setDirty(false);
      setMsg("Changes discarded.");
    } catch (err) {
      setMsg(errorText(err, "Could not discard the draft."));
    }
  }

  if (content.isPending) return <div className="card"><p className="muted notice">Loading texts...</p></div>;
  if (content.isError) {
    return (
      <div className="card">
        <p role="alert" className="form-error">
          {errorText(content.error, "Could not load the texts.")}{" "}
          <button type="button" className="btn" onClick={() => content.refetch()}>Try again</button>
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="content-toolbar">
        <label className="search content-search">
          <Icon name="search" size={18} />
          <input type="search" placeholder="Search key, English or Urdu..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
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
        <button type="button" className="btn" disabled={busy || (changedCount === 0 && !content.data.hasDraft)} onClick={() => setAsk(true)}>Discard</button>
        <ConfirmDialog
          open={ask}
          danger
          title="Discard text changes?"
          message="Unsaved edits and the saved text draft will be removed."
          confirmLabel="Discard"
          onCancel={() => setAsk(false)}
          onConfirm={() => {
            setAsk(false);
            void discard();
          }}
        />
        <button type="button" className="btn btn-primary" disabled={busy || changedCount === 0} onClick={() => void save()}>
          <Icon name="check" size={18} /> Save draft
        </button>
      </div>

      {msg ? <p role="status" className="muted notice">{msg}</p> : null}

      <div className="table-wrap">
        <table className="table content-table" aria-busy={content.isFetching}>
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
                    {open ? <textarea className="cell-input" value={c.en} onChange={(ev) => update(e, { en: ev.target.value })} /> : c.en}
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