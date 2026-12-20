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
import {
  DATASETS_PAGE_SIZE,
  DATASETS_PATH,
  DEFAULT_OPTIONS,
  createBody,
  dataKeys,
  datasetPath,
  datasetsPath,
  patchBody,
  statusLabel,
  tooBig,
  type DatasetOptions,
  type DatasetRow,
  type DatasetStatus,
} from "@/lib/dataApi";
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
  base: { name: string; layout: string; map: Record<string, string>; options: DatasetOptions | null } | null;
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
  const [options, setOptions] = useState<DatasetOptions>(DEFAULT_OPTIONS);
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
    setOptions(DEFAULT_OPTIONS);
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
        base: { name: full.name, layout: full.layout, map: full.map, options: full.options ?? null },
      });
      setLayout(full.layout as Layout);
      setMap(full.map);
      setOptions(full.options ?? DEFAULT_OPTIONS);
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
        const body = createBody({ name, layout, map, rows: work.rows, options });
        if (tooBig(body)) {
          setError("This data is too big to save. Split it into smaller files.");
          setBusy(false);
          return;
        }
        await api(DATASETS_PATH, { method: "POST", body: JSON.stringify(body) });
        setMsg('"' + name.trim() + '" saved as a Draft (' + LAYOUTS[layout].label + "). Publish it in Publish Center.");
      } else if (work.base) {
        const body = patchBody(work.base, { name, layout, map, options });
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
          <span className="stat-icon">
            <Icon name="database" size={22} />
          </span>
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
              <button type="button" className="btn" disabled={!editable} onClick={() => ingest(SAMPLE_JSON, "phone-store-sample.json")}>
                Use sample JSON
              </button>
              <button
                type="button"
                className="btn"
                disabled={!editable}
                onClick={async () => void ingestCsv((await import("@/lib/tabular")).SAMPLE_CSV, "sample-urdu-headers.csv")}
              >
                Use sample CSV
              </button>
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
          {error ? (
            <p role="alert" className="form-error">
              {error}
            </p>
          ) : null}
          {msg ? (
            <p role="status" className="muted notice" style={{ marginTop: 12 }}>
              {msg}
            </p>
          ) : null}
        </div>

        {work ? (
          <>
            <div className="card">
              <div className="card-head">
                <h3>{work.mode === "edit" ? (locked ? "Published data (cannot be changed)" : "Edit draft") : "2. Detected structure"}</h3>
                <span className="muted">
                  {work.rows.length} records | {work.fields.length} fields | {work.note}
                </span>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>Type</th>
                      <th>Example</th>
                      <th>Filled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {work.fields.map((f) => (
                      <tr key={f.key}>
                        <td>
                          <span className="key-chip">{f.key}</span>
                        </td>
                        <td>
                          <span className="badge badge-review">{f.type}</span>
                        </td>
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
                <span className="muted">
                  {matched} of {LAYOUTS[layout].slots.length} matched
                </span>
              </div>
              {LAYOUTS[layout].slots.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>
                  The table shows the first 6 fields automatically.
                </p>
              ) : (
                <div className="map-grid">
                  {LAYOUTS[layout].slots.map((s) => (
                    <div key={s.key} className="field">
                      <label htmlFor={"map-" + s.key}>{s.label}</label>
                      <select
                        id={"map-" + s.key}
                        className="select-input"
                        value={map[s.key] ?? ""}
                        disabled={locked}
                        onChange={(ev) => setMap((m) => ({ ...m, [s.key]: ev.target.value }))}
                      >
                        <option value="">- none -</option>
                        {work.fields.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.key}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {layout === "custom" ? (
              <div className="card">
                <div className="card-head">
                  <h3>How it looks</h3>
                  <span className="muted">Custom design: the columns you picked above are shown like this</span>
                </div>
                <div className="map-grid">
                  <div className="field">
                    <label htmlFor="opt-view">List style</label>
                    <select
                      id="opt-view"
                      className="select-input"
                      value={options.view}
                      disabled={locked}
                      onChange={(ev) => setOptions((o) => ({ ...o, view: ev.target.value as DatasetOptions["view"] }))}
                    >
                      <option value="list">List (one row per record)</option>
                      <option value="grid">Grid of cards</option>
                      <option value="table">Table (first 6 fields)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="opt-button">Button text (optional)</label>
                    <input
                      id="opt-button"
                      value={options.button ?? ""}
                      maxLength={30}
                      disabled={locked}
                      placeholder="Call now"
                      onChange={(ev) => setOptions((o) => ({ ...o, button: ev.target.value }))}
                    />
                  </div>
                </div>
                <p className="muted" style={{ marginBottom: 0 }}>
                  The button shows on the record page when a Phone column is picked.
                </p>
              </div>
            ) : null}

            <div className="card">
              <div className="card-head">
                <h3>Live preview</h3>
                <span className="muted">Click the tabs to see every page of the client site</span>
              </div>
              <SitePreview layout={layout} map={map} rows={work.rows} fields={work.fields} options={options} />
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
                <button type="button" className="btn" onClick={() => setWork(null)}>
                  {locked ? "Close" : "Cancel"}
                </button>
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
              <span role="alert" className="form-error">
                {errorText(list.error, "Could not load the data.")}
              </span>{" "}
              <button type="button" className="btn" onClick={() => list.refetch()}>
                Try again
              </button>
            </p>
          ) : null}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Format</th>
                  <th>Records</th>
                  <th>Shops</th>
                  <th>Added</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.name}</strong>
                    </td>
                    <td>{LAYOUTS[d.layout as Layout]?.label ?? d.layout}</td>
                    <td>{d.records}</td>
                    <td>{d.shops}</td>
                    <td>{d.created}</td>
                    <td>
                      <span className={"badge " + (d.published ? "badge-published" : "badge-draft")}>{statusLabel(d)}</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {confirmId === d.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => void remove(d)}>
                              Delete
                            </button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn" onClick={() => void openSaved(d)}>
                              {d.published || !editable ? "View" : "Edit"}
                            </button>
                            <button type="button" className="btn" disabled={!editable} aria-label={"Remove " + d.name} onClick={() => setConfirmId(d.id)}>
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {list.isPending ? (
                  <tr>
                    <td colSpan={7} className="muted empty" aria-busy="true">
                      Loading data...
                    </td>
                  </tr>
                ) : rows.length === 0 && !list.isError ? (
                  <tr>
                    <td colSpan={7} className="muted empty">
                      {search || status ? "No data matches." : "Nothing saved yet. Upload a file above."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {list.data && list.data.pages > 1 ? (
            <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted">
                Page {list.data.page} of {list.data.pages} ({list.data.total} sets, {DATASETS_PAGE_SIZE} per page)
              </span>
              <span style={{ display: "inline-flex", gap: 8 }}>
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </button>
                <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
