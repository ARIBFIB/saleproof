# change49.ps1 - Data Manager on the real backend (Admin, api mode)
#
# Problem: Data Manager still keeps data sets in the browser (localStorage, 5 MB at most), but the API already has /datasets
#          (list, one data set with its records, add as draft, change a draft, remove) and Publish Center publishes the drafts.
# Fix: in NEXT_PUBLIC_AUTH_MODE=api the upload, structure table, format, field match and live preview work as before,
#      but "Save as draft" goes to POST /datasets, the list comes from GET /datasets (search, Draft / Published filter,
#      20 per page, shops count), a draft can be opened and changed (name, format, field match) with PATCH,
#      published data opens read-only, and Remove uses DELETE (the server refuses data that a shop still shows).
#      Demo mode keeps the old screen.
#
# Admin (Frontend\saleproof-admin):
#   NEW  src\lib\dataApi.ts                         small pure helpers (paths, request bodies, size check)
#   NEW  tests\dataApi.test.mjs
#   NEW  src\components\DataManagerApi.tsx
#   EDIT src\app\(dashboard)\data-manager\page.tsx  picks the right component by mode
#
# No new npm packages. No backup files are created. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change49.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Find-Dir([string]$rel) {
    $found = $null
    foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
        $d = $start
        while ($d -and -not $found) {
            $try = Join-Path $d $rel
            if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $found = $try }
            $d = Split-Path -Parent $d
        }
    }
    return $found
}
$adm = Find-Dir 'Frontend\saleproof-admin'
if (-not $adm) { Write-Host 'Could not find Frontend\saleproof-admin. Put this script inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Admin: ' + $adm) -ForegroundColor Cyan

# ---------- checks first (nothing is written until all pass) ----------
$page = Join-Path $adm 'src\app\(dashboard)\data-manager\page.tsx'
foreach ($f in @($page, (Join-Path $adm 'src\lib\datasets.ts'), (Join-Path $adm 'src\lib\queries.ts'), (Join-Path $adm 'src\lib\useDebounce.ts'), (Join-Path $adm 'src\components\SitePreview.tsx'))) {
    if (-not (Test-Path -LiteralPath $f)) { Write-Host ('Missing file: ' + $f + ' (apply the earlier changes first)') -ForegroundColor Red; exit 1 }
}
$raw = [System.IO.File]::ReadAllText($page)
$crlf = $raw.Contains("`r`n")
$pageText = $raw.Replace("`r`n", "`n")
$already = $pageText.Contains('DataManagerApi')
if (-not $already) {
    $imp = [regex]::Matches($pageText, '(?m)^import DataManager from "@/components/DataManager";[ \t]*$').Count
    $use = [regex]::Matches($pageText, '(?m)^([ \t]*)<DataManager />[ \t]*$').Count
    if ($imp -ne 1 -or $use -ne 1) { Write-Host 'data-manager\page.tsx does not look as expected. Nothing changed.' -ForegroundColor Red; exit 1 }
}

# ---------- NEW src\lib\dataApi.ts ----------
$lib = @'
// Small pure helpers for Data Manager in api mode. No imports, so they can be unit tested with `node --test`.

export const DATASETS_PAGE_SIZE = 20;
export const DATASETS_PATH = "/datasets";
// The server refuses a request body over 2 MB. A little less is allowed here so the screen says it first.
export const BODY_LIMIT_BYTES = 2 * 1024 * 1024 - 8 * 1024;

export type DatasetStatus = "" | "draft" | "published";
export type DatasetMap = Record<string, string>;

// One row of GET /datasets (no records inside).
export type DatasetRow = {
  id: string;
  name: string;
  layout: string;
  map: DatasetMap;
  fields: number;
  records: number;
  created: string;
  createdAt: string | null;
  published: boolean;
  publishedAt: string | null;
  shops: number;
};

export const dataKeys = {
  all: ["datasets"] as const,
  list: (page: number, q = "", status: DatasetStatus = "") => ["datasets", "list", page, q, status] as const,
};

// GET /datasets?page=..&limit=..&sort=-createdAt[&search=..][&status=..]
export function datasetsPath(page: number, search: string, status: DatasetStatus, limit = DATASETS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (status) p.set("status", status);
  return "/datasets?" + p.toString();
}

export const datasetPath = (id: string): string => "/datasets/" + encodeURIComponent(id);

// A field match without the "- none -" entries.
export function cleanMap(map: DatasetMap): DatasetMap {
  const out: DatasetMap = {};
  for (const k of Object.keys(map).sort()) if ((map[k] ?? "") !== "") out[k] = map[k];
  return out;
}

export function sameMap(a: DatasetMap, b: DatasetMap): boolean {
  return JSON.stringify(cleanMap(a)) === JSON.stringify(cleanMap(b));
}

// POST /datasets
export function createBody<R>(f: { name: string; layout: string; map: DatasetMap; rows: R[] }): { name: string; layout: string; map: DatasetMap; rows: R[] } {
  return { name: f.name.trim(), layout: f.layout, map: cleanMap(f.map), rows: f.rows };
}

// PATCH /datasets/:id. Only what changed. A new format always travels with its field match (the server needs both).
export function patchBody(
  base: { name: string; layout: string; map: DatasetMap },
  next: { name: string; layout: string; map: DatasetMap },
): { name?: string; layout?: string; map?: DatasetMap } {
  const out: { name?: string; layout?: string; map?: DatasetMap } = {};
  if (next.name.trim() !== base.name) out.name = next.name.trim();
  if (next.layout !== base.layout) {
    out.layout = next.layout;
    out.map = cleanMap(next.map);
  } else if (!sameMap(next.map, base.map)) {
    out.map = cleanMap(next.map);
  }
  return out;
}

// True when the request would be over the server limit.
export function tooBig(body: unknown): boolean {
  return new TextEncoder().encode(JSON.stringify(body)).length > BODY_LIMIT_BYTES;
}

export function statusLabel(d: { published: boolean }): "Published" | "Draft" {
  return d.published ? "Published" : "Draft";
}
'@

# ---------- NEW tests\dataApi.test.mjs ----------
$test = @'
import test from "node:test";
import assert from "node:assert/strict";
import { BODY_LIMIT_BYTES, cleanMap, createBody, datasetPath, datasetsPath, patchBody, sameMap, statusLabel, tooBig } from "../src/lib/dataApi.ts";

test("paths match the backend routes", () => {
  assert.equal(datasetsPath(3, " phones ", "published"), "/datasets?page=3&limit=20&sort=-createdAt&search=phones&status=published");
  assert.equal(datasetsPath(0, "", ""), "/datasets?page=1&limit=20&sort=-createdAt");
  assert.equal(datasetPath("abc"), "/datasets/abc");
});

test("cleanMap drops empty entries and sorts keys, sameMap ignores them", () => {
  assert.deepEqual(cleanMap({ price: "cost", name: "title", image: "" }), { name: "title", price: "cost" });
  assert.equal(sameMap({ a: "x", b: "" }, { a: "x" }), true);
  assert.equal(sameMap({ a: "x" }, { a: "y" }), false);
});

test("createBody trims the name and sends a clean map", () => {
  assert.deepEqual(createBody({ name: " Phones ", layout: "store", map: { name: "title", image: "" }, rows: [{ title: "a" }] }), {
    name: "Phones",
    layout: "store",
    map: { name: "title" },
    rows: [{ title: "a" }],
  });
});

test("patchBody sends only changes, and a new format together with its map", () => {
  const base = { name: "Phones", layout: "store", map: { name: "title" } };
  assert.deepEqual(patchBody(base, { ...base, name: " Phones " }), {});
  assert.deepEqual(patchBody(base, { ...base, name: "Mobiles" }), { name: "Mobiles" });
  assert.deepEqual(patchBody(base, { ...base, map: { name: "model", price: "" } }), { map: { name: "model" } });
  assert.deepEqual(patchBody(base, { name: "Phones", layout: "cards", map: { title: "title", image: "" } }), { layout: "cards", map: { title: "title" } });
  assert.deepEqual(patchBody(base, { name: "Phones", layout: "table", map: {} }), { layout: "table", map: {} });
});

test("tooBig follows the server body limit", () => {
  assert.equal(tooBig({ rows: [{ a: "x" }] }), false);
  assert.equal(tooBig({ text: "x".repeat(BODY_LIMIT_BYTES) }), true);
  assert.equal(statusLabel({ published: true }), "Published");
  assert.equal(statusLabel({ published: false }), "Draft");
});
'@

# ---------- NEW src\components\DataManagerApi.tsx ----------
$comp = @'
"use client";

// Data Manager on the real backend (NEXT_PUBLIC_AUTH_MODE=api). The upload, structure, format, field match and preview
// work as in DataManager (demo mode, in the browser). What changes is where the data lives: the list, a new draft, a change of
// a draft and removal go to /datasets. A new data set is a Draft until Publish Center makes it live. Published data is locked.

import { memo, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { api } from "@/lib/api";
import {
  LAYOUTS,
  LAYOUT_ORDER,
  MAX_BYTES,
  SAMPLE_JSON,
  analyze,
  autoMap,
  parseJson,
  suggestLayout,
  type FieldInfo,
  type Layout,
  type Row,
} from "@/lib/datasets";
import { DATASETS_PAGE_SIZE, DATASETS_PATH, createBody, dataKeys, datasetPath, datasetsPath, patchBody, statusLabel, tooBig, type DatasetRow, type DatasetStatus } from "@/lib/dataApi";
import { canEdit as roleCanEdit, useRole } from "@/lib/permissions";
import { keys, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { errorText } from "@/lib/usersApi";

// Loaded only when a file is chosen, and not redrawn while the name box is typed in.
const SitePreview = memo(
  dynamic(() => import("@/components/SitePreview"), {
    ssr: false,
    loading: () => <p className="muted">Loading preview...</p>,
  }),
);

type ListRes = {
  items: DatasetRow[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  stats: { total: number; published: number; drafts: number; records: number; formats: number };
};

// What is on the screen below the upload box: a new file, or an existing data set opened from the list.
type Work = {
  mode: "new" | "edit";
  id: string;
  readOnly: boolean;
  note: string;
  rows: Row[];
  fields: FieldInfo[];
  suggested: Layout;
  base: { name: string; layout: string; map: Record<string, string> } | null;
};

export default function DataManagerApi() {
  const qc = useQueryClient();
  const editable = roleCanEdit(useRole());
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DatasetStatus>("");
  const [page, setPage] = useState(1);
  const [work, setWork] = useState<Work | null>(null);
  const [layout, setLayout] = useState<Layout>("table");
  const [map, setMap] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, status]);

  const list = useApiQuery<ListRes>(dataKeys.list(page, search, status), datasetsPath(page, search, status), { keepPrevious: true, staleTime: 10_000 });
  const rows = list.data?.items ?? [];
  const stats = list.data?.stats;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: dataKeys.all }), qc.invalidateQueries({ queryKey: keys.publish.all })]);

  function ingestRows(data: Row[], note: string, fileName: string) {
    const fields = analyze(data);
    const suggested = suggestLayout(fields);
    setWork({ mode: "new", id: "", readOnly: false, note, rows: data, fields, suggested, base: null });
    setLayout(suggested);
    setMap(autoMap(suggested, fields));
    setName(fileName.replace(/\.(json|csv|tsv|txt|xlsx)$/i, ""));
    setError("");
    setMsg("");
  }

  function ingest(text: string, fileName: string) {
    const res = parseJson(text);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    ingestRows(res.rows, res.note, fileName);
  }

  async function ingestCsv(text: string, fileName: string) {
    const { parseCsv } = await import("@/lib/tabular");
    const res = parseCsv(text);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    ingestRows(res.rows, res.note, fileName);
  }

  function onFile(file: File | undefined) {
    if (!file || !editable) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".xls")) {
      setError("Old .xls files are not supported. In Excel choose Save As and pick .xlsx (or CSV), then upload that.");
      return;
    }
    if (!/\.(json|csv|tsv|txt|xlsx)$/i.test(lower)) {
      setError("Please choose a .json, .csv or .xlsx file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("File is over 1 MB. Split it into smaller files.");
      return;
    }
    if (lower.endsWith(".xlsx")) {
      file
        .arrayBuffer()
        .then(async (b) => (await import("@/lib/tabular")).readXlsx(b))
        .then((res) => {
          if ("error" in res) setError(res.error);
          else ingestRows(res.rows, res.note, file.name);
        })
        .catch(() => setError("Could not read the file."));
      return;
    }
    file
      .text()
      .then((t) => {
        const looksJson = lower.endsWith(".json") || (lower.endsWith(".txt") && /^[\s\uFEFF]*[[{]/.test(t));
        if (looksJson) ingest(t, file.name);
        else void ingestCsv(t, file.name);
      })
      .catch(() => setError("Could not read the file."));
  }

  function chooseLayout(l: Layout) {
    setLayout(l);
    if (work) setMap(autoMap(l, work.fields));
  }

  // Opens a saved data set with its records. A draft can be changed, published data is only shown.
  async function openSaved(d: DatasetRow) {
    setError("");
    setMsg("");
    setConfirmId(null);
    try {
      const res = await api<{ dataset: DatasetRow & { rows: Row[] } }>(datasetPath(d.id));
      const full = res.dataset;
      const fields = analyze(full.rows);
      setWork({
        mode: "edit",
        id: full.id,
        readOnly: full.published,
        note: full.records + " records",
        rows: full.rows,
        fields,
        suggested: full.layout as Layout,
        base: { name: full.name, layout: full.layout, map: full.map },
      });
      setLayout(full.layout as Layout);
      setMap(full.map);
      setName(full.name);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(errorText(e, "Could not open this data."));
    }
  }

  async function save() {
    if (!work || work.readOnly) return;
    if (name.trim().length < 2) {
      setError("Enter a name for this data.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (work.mode === "new") {
        const body = createBody({ name, layout, map, rows: work.rows });
        if (tooBig(body)) {
          setError("This data is too big to save. Split it into smaller files.");
          setBusy(false);
          return;
        }
        await api(DATASETS_PATH, { method: "POST", body: JSON.stringify(body) });
        setMsg('"' + name.trim() + '" saved as a Draft (' + LAYOUTS[layout].label + "). Publish it in Publish Center.");
      } else if (work.base) {
        const body = patchBody(work.base, { name, layout, map });
        if (Object.keys(body).length === 0) {
          setMsg("No changes to save.");
        } else {
          await api(datasetPath(work.id), { method: "PATCH", body: JSON.stringify(body) });
          setMsg('"' + name.trim() + '" was updated.');
        }
      }
      await refresh();
      setWork(null);
    } catch (e) {
      setError(errorText(e, "Could not save this data."));
    }
    setBusy(false);
  }

  async function remove(d: DatasetRow) {
    setConfirmId(null);
    try {
      await api<void>(datasetPath(d.id), { method: "DELETE" });
      await refresh();
      if (work?.id === d.id) setWork(null);
      setMsg(d.name + " removed.");
    } catch (e) {
      setMsg(errorText(e, "Could not remove this data."));
    }
  }

  const matched = LAYOUTS[layout].slots.filter((s) => (map[s.key] ?? "") !== "").length;
  const locked = !!work?.readOnly;

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="database" size={22} /></span>
          <div className="stat-value">{stats?.total ?? 0}</div>
          <div className="stat-label">Saved data sets</div>
        </div>
        <MiniStat label="Total records" value={(stats?.records ?? 0).toLocaleString("en-US")} icon="type" variant="plain" tone="light" />
        <MiniStat label="Waiting to publish" value={String(stats?.drafts ?? 0)} icon="clock" variant="plain" tone="light" />
        <MiniStat label="Formats in use" value={String(stats?.formats ?? 0)} icon="palette" variant="plain" tone="dark" />
      </div>

      <div className="stack">
        <div className="card">
          <div className="card-head">
            <h3>1. Upload data file</h3>
            <div className="row-actions">
              <button type="button" className="btn" disabled={!editable} onClick={() => ingest(SAMPLE_JSON, "phone-store-sample.json")}>Use sample JSON</button>
              <button type="button" className="btn" disabled={!editable} onClick={async () => void ingestCsv((await import("@/lib/tabular")).SAMPLE_CSV, "sample-urdu-headers.csv")}>Use sample CSV</button>
            </div>
          </div>
          {!editable ? <p className="muted notice">Only Owners and Editors can add or change data.</p> : null}
          <label
            className={"dropzone" + (dragging ? " over" : "")}
            onDragOver={(ev) => {
              ev.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(ev) => {
              ev.preventDefault();
              setDragging(false);
              onFile(ev.dataTransfer.files[0]);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>Drop a .json, .csv or .xlsx file here or click to browse</strong>
            <span className="muted">JSON list or object, or CSV / Excel with column names in the first row. Up to 1 MB.</span>
            <input
              type="file"
              accept=".json,.csv,.tsv,.txt,.xlsx,application/json,text/csv"
              className="sr-only"
              disabled={!editable}
              onChange={(ev) => {
                onFile(ev.target.files?.[0]);
                ev.target.value = "";
              }}
            />
          </label>
          {error ? <p role="alert" className="form-error">{error}</p> : null}
          {msg ? <p role="status" className="muted notice" style={{ marginTop: 12 }}>{msg}</p> : null}
        </div>

        {work ? (
          <>
            <div className="card">
              <div className="card-head">
                <h3>{work.mode === "edit" ? (locked ? "Published data (cannot be changed)" : "Edit draft") : "2. Detected structure"}</h3>
                <span className="muted">{work.rows.length} records | {work.fields.length} fields | {work.note}</span>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Field</th><th>Type</th><th>Example</th><th>Filled</th></tr>
                  </thead>
                  <tbody>
                    {work.fields.map((f) => (
                      <tr key={f.key}>
                        <td><span className="key-chip">{f.key}</span></td>
                        <td><span className="badge badge-review">{f.type}</span></td>
                        <td>{f.sample || <span className="muted">-</span>}</td>
                        <td>{f.filled}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3>3. Choose frontend format</h3>
                <span className="muted">{work.mode === "new" ? "Suggested: " + LAYOUTS[work.suggested].label : "Now: " + LAYOUTS[layout].label}</span>
              </div>
              <div className="layout-grid">
                {LAYOUT_ORDER.map((l) => (
                  <button key={l} type="button" disabled={locked} className={"layout-opt" + (layout === l ? " active" : "")} onClick={() => chooseLayout(l)}>
                    <strong>{LAYOUTS[l].label}</strong>
                    <span className="muted">{LAYOUTS[l].desc}</span>
                    {work.mode === "new" && l === work.suggested ? <span className="badge badge-live">Suggested</span> : null}
                  </button>
                ))}
              </div>

              <div className="card-head" style={{ marginTop: 22 }}>
                <h3>4. Match fields</h3>
                <span className="muted">{matched} of {LAYOUTS[layout].slots.length} matched</span>
              </div>
              {LAYOUTS[layout].slots.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>The table shows the first 6 fields automatically.</p>
              ) : (
                <div className="map-grid">
                  {LAYOUTS[layout].slots.map((s) => (
                    <div key={s.key} className="field">
                      <label htmlFor={"map-" + s.key}>{s.label}</label>
                      <select id={"map-" + s.key} className="select-input" value={map[s.key] ?? ""} disabled={locked} onChange={(ev) => setMap((m) => ({ ...m, [s.key]: ev.target.value }))}>
                        <option value="">- none -</option>
                        {work.fields.map((f) => (
                          <option key={f.key} value={f.key}>{f.key}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h3>Live preview</h3>
                <span className="muted">Click the tabs to see every page of the client site</span>
              </div>
              <SitePreview layout={layout} map={map} rows={work.rows} fields={work.fields} />
            </div>

            <div className="card">
              <div className="field" style={{ maxWidth: 380 }}>
                <label htmlFor="ds-name">Name of this data</label>
                <input id="ds-name" value={name} disabled={locked} onChange={(ev) => setName(ev.target.value)} placeholder="Phone store" />
              </div>
              <div className="pub-actions">
                {locked ? null : (
                  <button type="button" className="btn btn-primary" disabled={busy || !editable} onClick={() => void save()}>
                    <Icon name="check" size={18} /> {busy ? "Saving..." : work.mode === "edit" ? "Save changes" : "Save as draft"}
                  </button>
                )}
                <button type="button" className="btn" onClick={() => setWork(null)}>{locked ? "Close" : "Cancel"}</button>
              </div>
            </div>
          </>
        ) : null}

        <div className="card">
          <div className="card-head">
            <h3>Saved data</h3>
            <span className="muted">{list.data?.total ?? 0} sets</span>
          </div>
          <div className="content-toolbar">
            <label className="search content-search">
              <Icon name="search" size={18} />
              <input type="search" placeholder="Search data..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
            </label>
            <select className="select-input select-sm" value={status} onChange={(ev) => setStatus(ev.target.value as DatasetStatus)} aria-label="Status">
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>
          {list.isError ? (
            <p>
              <span role="alert" className="form-error">{errorText(list.error, "Could not load the data.")}</span>{" "}
              <button type="button" className="btn" onClick={() => list.refetch()}>Try again</button>
            </p>
          ) : null}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th><th>Format</th><th>Records</th><th>Shops</th><th>Added</th><th>Status</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{LAYOUTS[d.layout as Layout]?.label ?? d.layout}</td>
                    <td>{d.records}</td>
                    <td>{d.shops}</td>
                    <td>{d.created}</td>
                    <td><span className={"badge " + (d.published ? "badge-published" : "badge-draft")}>{statusLabel(d)}</span></td>
                    <td>
                      <div className="row-actions">
                        {confirmId === d.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => void remove(d)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn" onClick={() => void openSaved(d)}>{d.published || !editable ? "View" : "Edit"}</button>
                            <button type="button" className="btn" disabled={!editable} aria-label={"Remove " + d.name} onClick={() => setConfirmId(d.id)}>Remove</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {list.isPending ? (
                  <tr><td colSpan={7} className="muted empty" aria-busy="true">Loading data...</td></tr>
                ) : rows.length === 0 && !list.isError ? (
                  <tr><td colSpan={7} className="muted empty">{search || status ? "No data matches." : "Nothing saved yet. Upload a file above."}</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {list.data && list.data.pages > 1 ? (
            <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted">Page {list.data.page} of {list.data.pages} ({list.data.total} sets, {DATASETS_PAGE_SIZE} per page)</span>
              <span style={{ display: "inline-flex", gap: 8 }}>
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
                <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
'@

# ---------- write everything ----------
function Put([string]$path, [string]$text) {
    $dir = Split-Path -Parent $path
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    [System.IO.File]::WriteAllText($path, $text.Replace("`r`n", "`n"), $utf8)
    Write-Host ('  wrote ' + $path.Substring($adm.Length + 1)) -ForegroundColor Green
}
Put (Join-Path $adm 'src\lib\dataApi.ts') $lib
Put (Join-Path $adm 'tests\dataApi.test.mjs') $test
Put (Join-Path $adm 'src\components\DataManagerApi.tsx') $comp

if (-not $already) {
    $pageText = [regex]::Replace($pageText, '(?m)^import DataManager from "@/components/DataManager";[ \t]*$',
        "import DataManager from `"@/components/DataManager`";`nimport DataManagerApi from `"@/components/DataManagerApi`";")
    $pageText = [regex]::Replace($pageText, '(?m)^([ \t]*)<DataManager />[ \t]*$',
        '$1{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <DataManagerApi /> : <DataManager />}')
    if ($crlf) { $pageText = $pageText.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($page, $pageText, $utf8)
    Write-Host '  edited src\app\(dashboard)\data-manager\page.tsx' -ForegroundColor Green
} else {
    Write-Host '  data-manager\page.tsx already updated' -ForegroundColor Yellow
}

# ---------- verify ----------
Push-Location $adm
try {
    Write-Host 'Running typecheck and tests...' -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'typecheck failed' }
    npm test
    if ($LASTEXITCODE -ne 0) { throw 'tests failed' }
    Write-Host 'change49 done. Set NEXT_PUBLIC_AUTH_MODE=api, open Data Manager, upload a file, save as draft, then publish it in Publish Center.' -ForegroundColor Green
} finally { Pop-Location }