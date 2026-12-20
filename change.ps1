# change31.ps1 - Content Manager and Publish Center on the backend (api mode).
# Content Manager: live texts and draft from /content, Save draft / Discard to /content/draft.
# Publish Center: waiting list, Publish, Discard all, Release history and Roll back from /publish.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change31.ps1
# Demo mode (NEXT_PUBLIC_AUTH_MODE not "api") keeps working exactly as before, saved in the browser.
# Safety: checks every edit in memory first. Nothing is written if a check fails. No backup folder (use git).

$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
$admin = Join-Path $root "Frontend\saleproof-admin"
if (-not (Test-Path (Join-Path $admin "package.json"))) { throw "Run this from the Code2 folder (Frontend\saleproof-admin not found)." }

$utf8 = New-Object System.Text.UTF8Encoding($false)

function Norm([string]$s) { return ($s -replace "`r", "") }

function Read-File([string]$rel) {
  $p = Join-Path $admin $rel
  if (-not (Test-Path -LiteralPath $p)) { throw "Missing file: $rel" }
  $raw = [IO.File]::ReadAllText($p)
  return [pscustomobject]@{ Path = $p; Rel = $rel; Crlf = ($raw -match "`r`n"); Text = (Norm $raw) }
}

function Swap([string]$text, [string]$old, [string]$new, [string]$what) {
  $old = Norm $old; $new = Norm $new
  $i = $text.IndexOf($old)
  if ($i -lt 0) { throw "Could not find the place to edit ($what). The file differs from what this script expects." }
  if ($text.IndexOf($old, $i + 1) -ge 0) { throw "The place to edit is not unique ($what)." }
  return $text.Substring(0, $i) + $new + $text.Substring($i + $old.Length)
}

# ---------- New files ----------

$contentApiTs = @'
// Small pure helpers for Content Manager and Publish Center in api mode. No imports, so they can be unit tested with `node --test`.

export type Pair = { en: string; ur: string };

export const samePair = (a: Pair, b: Pair): boolean => a.en === b.en && a.ur === b.ur;

// Only the texts that differ from what is live (or from the built-in text). This is what PUT /content/draft receives.
export function changedEntries(keys: string[], edits: Record<string, Pair>, base: (key: string) => Pair): Record<string, Pair> {
  const out: Record<string, Pair> = {};
  for (const k of keys) {
    const e = edits[k];
    if (e && !samePair(e, base(k))) out[k] = e;
  }
  return out;
}

const SCOPE_LABEL: Record<string, string> = {
  content: "Content Manager (texts)",
  theme: "Theme Manager",
  features: "Feature Toggles",
  ads: "Ads Manager",
  datasets: "Data Manager",
  downloads: "Downloads Manager",
};

export const scopeLabel = (id: string): string => SCOPE_LABEL[id] ?? id;

// Which icon a waiting item uses in the list.
const SCOPE_ICON: Record<string, "type" | "palette" | "toggle" | "layout" | "database" | "download" | "upload"> = {
  content: "type",
  theme: "palette",
  features: "toggle",
  ads: "layout",
  datasets: "database",
  downloads: "download",
};

export const scopeIcon = (id: string) => SCOPE_ICON[id] ?? "upload";

export type HistoryItem = { id: string; key: string; by: string; at: string };

export const HISTORY_LIMIT = 50;
export const historyPath = (limit = HISTORY_LIMIT): string => "/publish/history?limit=" + Math.min(100, Math.max(1, Math.floor(limit)));

// The list is newest first, so the first entry of each kind is the one that is live now.
export function liveIds(items: HistoryItem[]): Set<string> {
  const seen = new Set<string>();
  const live = new Set<string>();
  for (const it of items) {
    if (seen.has(it.key)) continue;
    seen.add(it.key);
    live.add(it.id);
  }
  return live;
}
'@

$contentApiTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { changedEntries, historyPath, liveIds, scopeIcon, scopeLabel } from "../src/lib/contentApi.ts";

test("changedEntries keeps only texts that differ from the base", () => {
  const base = (k) => ({ en: k, ur: "" });
  const edits = { a: { en: "a", ur: "" }, b: { en: "B", ur: "" }, c: { en: "c", ur: "x" }, zz: { en: "q", ur: "q" } };
  assert.deepEqual(changedEntries(["a", "b", "c", "d"], edits, base), { b: { en: "B", ur: "" }, c: { en: "c", ur: "x" } });
  assert.deepEqual(changedEntries(["a"], {}, base), {});
});

test("liveIds marks the newest entry of each kind", () => {
  const items = [
    { id: "3", key: "content", by: "x", at: "" },
    { id: "2", key: "theme", by: "x", at: "" },
    { id: "1", key: "content", by: "x", at: "" },
  ];
  assert.deepEqual([...liveIds(items)].sort(), ["2", "3"]);
  assert.equal(liveIds([]).size, 0);
});

test("labels, icons and history path", () => {
  assert.equal(scopeLabel("theme"), "Theme Manager");
  assert.equal(scopeLabel("other"), "other");
  assert.equal(scopeIcon("content"), "type");
  assert.equal(scopeIcon("other"), "upload");
  assert.equal(historyPath(), "/publish/history?limit=50");
  assert.equal(historyPath(500), "/publish/history?limit=100");
});
'@

$editorApiTsx = @'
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
'@

$publishApiTsx = @'
"use client";

// Publish Center on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as PublishCenter (demo mode, saved in the browser),
// but the waiting list, Publish, Discard and Release history come from /publish. A rollback puts an older copy live again;
// a draft that is waiting is kept.

import Link from "next/link";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useToast } from "@/components/Toast";
import { useEscape } from "@/lib/a11y";
import { HISTORY_LIMIT, historyPath, liveIds, scopeIcon, scopeLabel, type HistoryItem } from "@/lib/contentApi";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

type Waiting = { id: string; title: string; meta: string };
type PendingRes = { items: Waiting[]; count: number };
type HistoryRes = { items: HistoryItem[] };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function PublishCenterApi() {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [askPublish, setAskPublish] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const pending = useApiQuery<PendingRes>(keys.publish.pending, "/publish/pending", { staleTime: 5_000 });
  const history = useApiQuery<HistoryRes>(keys.publish.history, historyPath(), { staleTime: 5_000 });

  const refresh = [keys.publish.all, keys.content];
  const publish = useApiMutation<{ published: string[] }, void>("POST", "/publish", { invalidate: refresh, toBody: () => undefined });
  const discard = useApiMutation<{ discarded: string[] }, void>("POST", "/publish/discard", { invalidate: refresh, toBody: () => undefined });
  const rollback = useApiMutation<{ key: string; restored: string }, { id: string }>("POST", (b) => "/publish/history/" + b.id + "/rollback", {
    invalidate: refresh,
    toBody: () => undefined,
  });
  const busy = publish.isPending || discard.isPending || rollback.isPending;

  const items = pending.data?.items ?? [];
  const rows = history.data?.items ?? [];
  const liveSet = liveIds(rows);

  async function doPublish() {
    try {
      const res = await publish.mutateAsync();
      toast.success(res.published.length + (res.published.length === 1 ? " change group is" : " change groups are") + " now live.");
    } catch (err) {
      toast.error(errorText(err, "Could not publish."));
    }
  }

  async function doDiscard() {
    try {
      const res = await discard.mutateAsync();
      toast.success(res.discarded.length > 0 ? "Drafts discarded." : "Nothing was discarded.");
    } catch (err) {
      toast.error(errorText(err, "Could not discard the drafts."));
    }
  }

  async function doRollback(it: HistoryItem) {
    setConfirmId(null);
    try {
      await rollback.mutateAsync({ id: it.id });
      toast.success(scopeLabel(it.key) + ": the older version is live again. Your saved drafts were kept.");
    } catch (err) {
      toast.error(errorText(err, "Could not roll back."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="globe" size={22} /></span>
          <div className="stat-value">{rows[0] ? when(rows[0].at) : "-"}</div>
          <div className="stat-label">Last published</div>
          {rows[0] ? (
            <div className="stat-delta">
              <Icon name="check" size={14} /> {scopeLabel(rows[0].key)}
            </div>
          ) : null}
        </div>
        <MiniStat label="Pending changes" value={pending.data ? String(pending.data.count) : "-"} icon="clock" variant="plain" tone="light" />
        <MiniStat label={"Recent releases (last " + HISTORY_LIMIT + ")"} value={history.data ? String(rows.length) : "-"} icon="upload" variant="plain" tone="dark" />
      </div>

      <div className="dash-row">
        <div className="card">
          <div className="card-head">
            <h3>Pending changes</h3>
            <span className="muted">{pending.data ? pending.data.count : 0} waiting</span>
          </div>

          {pending.isPending ? (
            <p className="muted notice">Loading...</p>
          ) : pending.isError ? (
            <p role="alert" className="form-error">
              {errorText(pending.error, "Could not load the waiting list.")}{" "}
              <button type="button" className="btn" onClick={() => pending.refetch()}>Try again</button>
            </p>
          ) : items.length === 0 ? (
            <div className="pub-empty">
              <strong>Nothing to publish</strong>
              <p className="muted" style={{ margin: "4px 0 0" }}>Save a draft in Content Manager or Theme Manager and it will show up here.</p>
              <div className="quick">
                <Link href="/content-manager" className="btn">Content Manager</Link>
                <Link href="/theme-manager" className="btn">Theme Manager</Link>
              </div>
            </div>
          ) : (
            <>
              <ul className="activity">
                {items.map((p) => (
                  <li key={p.id}>
                    <span className="act-icon"><Icon name={scopeIcon(p.id)} size={18} /></span>
                    <div className="act-body">
                      <strong>{p.title}</strong>
                      <span className="muted">{p.meta}</span>
                    </div>
                    <span className="badge badge-draft">Draft</span>
                  </li>
                ))}
              </ul>

              <div className="pub-actions">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAskPublish(true)}>
                  <Icon name="upload" size={18} /> Publish changes
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => setAsk(true)}>Discard all</button>
                <ConfirmDialog
                  open={ask}
                  danger
                  title="Discard all drafts?"
                  message="All saved drafts will be removed. This cannot be undone."
                  confirmLabel="Discard all"
                  onCancel={() => setAsk(false)}
                  onConfirm={() => {
                    setAsk(false);
                    void doDiscard();
                  }}
                />
                <ConfirmDialog
                  open={askPublish}
                  title="Publish these changes?"
                  message={items.length + (items.length === 1 ? " change group goes" : " change groups go") + " live on the client site. You can roll back afterwards from Release history."}
                  confirmLabel="Publish now"
                  onCancel={() => setAskPublish(false)}
                  onConfirm={() => {
                    setAskPublish(false);
                    void doPublish();
                  }}
                />
              </div>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>How publishing works</h3>
          </div>
          <ol className="flow">
            <li>
              <strong>Edit</strong>
              <span>Change texts or theme and save a draft.</span>
            </li>
            <li>
              <strong>Review</strong>
              <span>Check the pending list on this page.</span>
            </li>
            <li>
              <strong>Publish</strong>
              <span>Sends the drafts live and keeps a copy of each new live version.</span>
            </li>
            <li>
              <strong>Roll back</strong>
              <span>Puts an older copy live again. Your drafts stay as they are.</span>
            </li>
          </ol>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>Release history</h3>
          <span className="muted">{rows.length} versions</span>
        </div>
        <div className="table-wrap">
          <table className="table" aria-busy={history.isFetching}>
            <thead>
              <tr>
                <th>Content</th>
                <th>Published by</th>
                <th>Date</th>
                <th>Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isLive = liveSet.has(r.id);
                return (
                  <tr key={r.id} className={isLive ? "row-live" : ""}>
                    <td><strong>{scopeLabel(r.key)}</strong></td>
                    <td>{r.by}</td>
                    <td>{when(r.at)}</td>
                    <td><span className={"badge " + (isLive ? "badge-live" : "badge-muted")}>{isLive ? "Live" : "Previous"}</span></td>
                    <td>
                      <div className="row-actions">
                        {isLive ? null : confirmId === r.id ? (
                          <>
                            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void doRollback(r)}>Confirm</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <button type="button" className="btn" disabled={busy} onClick={() => setConfirmId(r.id)}>Roll back</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {history.isPending ? (
                <tr><td colSpan={5} className="muted empty">Loading...</td></tr>
              ) : history.isError ? (
                <tr>
                  <td colSpan={5} className="empty">
                    <span role="alert" className="form-error">{errorText(history.error, "Could not load the release history.")}</span>{" "}
                    <button type="button" className="btn" onClick={() => history.refetch()}>Try again</button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={5} className="muted empty">No releases yet.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <p className="muted notice" style={{ margin: "14px 0 0" }}>
          Rolling back puts the older copy of that content live again. A draft that is waiting is kept.
        </p>
      </div>
    </>
  );
}
'@

# ---------- Plan every edit in memory first ----------

$queries = Read-File "src\lib\queries.ts"
$contentPage = Read-File "src\app\(dashboard)\content-manager\page.tsx"
$publishPage = Read-File "src\app\(dashboard)\publish-center\page.tsx"

$queriesNew = $queries.Text
if ($queriesNew -notmatch "publish: \{") {
  $keysNew = @'
  permissions: ["permissions"] as const,
  content: ["content"] as const,
  publish: {
    all: ["publish"] as const,
    pending: ["publish", "pending"] as const,
    history: ["publish", "history"] as const,
  },
'@
  $keysNew = $keysNew.TrimEnd("`n")
  $queriesNew = Swap $queriesNew '  permissions: ["permissions"] as const,' $keysNew "queries keys"
}

$contentNew = $contentPage.Text
if ($contentNew -notmatch "ContentEditorApi") {
  $imp = 'import ContentEditor from "@/components/ContentEditor";' + "`n" + 'import ContentEditorApi from "@/components/ContentEditorApi";'
  $contentNew = Swap $contentNew 'import ContentEditor from "@/components/ContentEditor";' $imp "content page import"
  $contentNew = Swap $contentNew '<ContentEditor />' '{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <ContentEditorApi /> : <ContentEditor />}' "content page screen"
}

$publishNew = $publishPage.Text
if ($publishNew -notmatch "PublishCenterApi") {
  $imp2 = 'import PublishCenter from "@/components/PublishCenter";' + "`n" + 'import PublishCenterApi from "@/components/PublishCenterApi";'
  $publishNew = Swap $publishNew 'import PublishCenter from "@/components/PublishCenter";' $imp2 "publish page import"
  $publishNew = Swap $publishNew '<PublishCenter />' '{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <PublishCenterApi /> : <PublishCenter />}' "publish page screen"
}

# ---------- Write ----------

function Write-Out($file, [string]$text) {
  $out = $text
  if ($file.Crlf) { $out = $text -replace "`n", "`r`n" }
  [IO.File]::WriteAllText($file.Path, $out, $utf8)
}
function Write-New([string]$path, [string]$text) {
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  [IO.File]::WriteAllText($path, ((Norm $text) -replace "`n", "`r`n"), $utf8)
}

Write-Out $queries $queriesNew
Write-Out $contentPage $contentNew
Write-Out $publishPage $publishNew
Write-New (Join-Path $admin "src\lib\contentApi.ts") $contentApiTs
Write-New (Join-Path $admin "tests\contentApi.test.mjs") $contentApiTest
Write-New (Join-Path $admin "src\components\ContentEditorApi.tsx") $editorApiTsx
Write-New (Join-Path $admin "src\components\PublishCenterApi.tsx") $publishApiTsx
Write-Host "Written: queries.ts, content-manager page, publish-center page, contentApi.ts, contentApi.test.mjs, ContentEditorApi.tsx, PublishCenterApi.tsx"

# ---------- Check ----------

# npm writes warnings to stderr; do not let that stop the checks.
$ErrorActionPreference = "Continue"
Push-Location $admin
try {
  Write-Host "Running typecheck..."
  npm run typecheck
  Write-Host "Running tests..."
  npm test
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Done. To undo: git restore the 3 edited files and delete the 4 new ones (git status shows them)."
Write-Host "To see it: NEXT_PUBLIC_AUTH_MODE=api and NEXT_PUBLIC_API_URL in Frontend\saleproof-admin\.env.local, API running. Edit a text in Content Manager, Save draft, then open Publish Center and Publish."