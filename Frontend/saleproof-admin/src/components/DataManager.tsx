"use client";

import { useAutoDismiss } from "@/lib/useAutoDismiss";

import { memo, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { useEscape } from "@/lib/a11y";
import MiniStat from "@/components/MiniStat";
import dynamic from "next/dynamic";
import {
  LAYOUTS,
  LAYOUT_ORDER,
  MAX_BYTES,
  SAMPLE_JSON,
  analyze,
  autoMap,
  dateLabel,
  loadDatasets,
  parseJson,
  saveDatasets,
  suggestLayout,
  type Dataset,
  type FieldInfo,
  type Layout,
  type Row,
} from "@/lib/datasets";

type Draft = { note: string; rows: Row[]; fields: FieldInfo[]; suggested: Layout };

// Loaded only when a file is chosen, and not redrawn while the name box is typed in.
const SitePreview = memo(
  dynamic(() => import("@/components/SitePreview"), {
    ssr: false,
    loading: () => <p className="muted">Loading preview...</p>,
  }),
);

export default function DataManager() {
  const [saved, setSaved] = useState<Dataset[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [layout, setLayout] = useState<Layout>("table");
  const [map, setMap] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [dragging, setDragging] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  useEffect(() => {
    setSaved(loadDatasets());
  }, []);

  function ingestRows(rows: Row[], note: string, fileName: string) {
    const fields = analyze(rows);
    const suggested = suggestLayout(fields);
    setDraft({ note, rows, fields, suggested });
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
    if (!file) return;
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
        else ingestCsv(t, file.name);
      })
      .catch(() => setError("Could not read the file."));
  }

  function chooseLayout(l: Layout) {
    setLayout(l);
    if (draft) setMap(autoMap(l, draft.fields));
  }

  function save() {
    if (!draft) return;
    if (name.trim().length < 2) {
      setError("Enter a name for this data.");
      return;
    }
    const ds: Dataset = {
      id: "d" + Date.now(),
      name: name.trim(),
      layout,
      map,
      rows: draft.rows,
      fields: draft.fields.length,
      created: dateLabel(),
      published: false,
    };
    const next = [ds, ...saved];
    if (!saveDatasets(next)) {
      setError("Too large to save in this browser. Try a smaller file.");
      return;
    }
    setSaved(next);
    setDraft(null);
    setError("");
    setMsg('"' + ds.name + '" saved as a Draft (' + LAYOUTS[layout].label + ").");
  }

  function remove(id: string) {
    const next = saved.filter((d) => d.id !== id);
    saveDatasets(next);
    setSaved(next);
    setConfirmId(null);
    setMsg("Data removed.");
  }

  const totalRows = saved.reduce((sum, d) => sum + d.rows.length, 0);
  const formats = new Set(saved.map((d) => d.layout)).size;
  const matched = LAYOUTS[layout].slots.filter((s) => (map[s.key] ?? "") !== "").length;

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon">
            <Icon name="database" size={22} />
          </span>
          <div className="stat-value">{saved.length}</div>
          <div className="stat-label">Saved data sets</div>
        </div>
        <MiniStat label="Total records" value={totalRows.toLocaleString("en-US")} icon="type" variant="plain" tone="light" />
        <MiniStat label="Formats in use" value={String(formats)} icon="palette" variant="plain" tone="dark" />
      </div>

      <div className="stack">
        <div className="card">
          <div className="card-head">
            <h3>1. Upload data file</h3>
            <div className="row-actions">
              <button type="button" className="btn" onClick={() => ingest(SAMPLE_JSON, "phone-store-sample.json")}>
                Use sample JSON
              </button>
              <button type="button" className="btn" onClick={async () => ingestCsv((await import("@/lib/tabular")).SAMPLE_CSV, "sample-urdu-headers.csv")}>
                Use sample CSV
              </button>
            </div>
          </div>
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

        {draft ? (
          <>
            <div className="card">
              <div className="card-head">
                <h3>2. Detected structure</h3>
                <span className="muted">
                  {draft.rows.length} records | {draft.fields.length} fields | {draft.note}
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
                    {draft.fields.map((f) => (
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
                <span className="muted">Suggested: {LAYOUTS[draft.suggested].label}</span>
              </div>
              <div className="layout-grid">
                {LAYOUT_ORDER.filter((l) => l !== "custom").map((l) => (
                  <button key={l} type="button" className={"layout-opt" + (layout === l ? " active" : "")} onClick={() => chooseLayout(l)}>
                    <strong>{LAYOUTS[l].label}</strong>
                    <span className="muted">{LAYOUTS[l].desc}</span>
                    {l === draft.suggested ? <span className="badge badge-live">Suggested</span> : null}
                  </button>
                ))}
              </div>

              <div className="card-head" style={{ marginTop: 22 }}>
                <h3>4. Match fields</h3>
                <span className="muted">
                  {matched} of {LAYOUTS[layout].slots.length} matched automatically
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
                        onChange={(ev) => setMap((m) => ({ ...m, [s.key]: ev.target.value }))}
                      >
                        <option value="">- none -</option>
                        {draft.fields.map((f) => (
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

            <div className="card">
              <div className="card-head">
                <h3>Live preview</h3>
                <span className="muted">Click the tabs to see every page of the client site</span>
              </div>
              <SitePreview layout={layout} map={map} rows={draft.rows} fields={draft.fields} />
            </div>

            <div className="card">
              <div className="field" style={{ maxWidth: 380 }}>
                <label htmlFor="ds-name">Name of this data</label>
                <input id="ds-name" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Phone store" />
              </div>
              <div className="pub-actions">
                <button type="button" className="btn btn-primary" onClick={save}>
                  <Icon name="check" size={18} /> Save as draft
                </button>
                <button type="button" className="btn" onClick={() => setDraft(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </>
        ) : null}

        <div className="card">
          <div className="card-head">
            <h3>Saved data</h3>
            <span className="muted">{saved.length} sets</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Format</th>
                  <th>Records</th>
                  <th>Added</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {saved.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.name}</strong>
                    </td>
                    <td>{LAYOUTS[d.layout].label}</td>
                    <td>{d.rows.length}</td>
                    <td>{d.created}</td>
                    <td>
                      <span className={"badge " + (d.published ? "badge-published" : "badge-draft")}>{d.published ? "Published" : "Draft"}</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        {confirmId === d.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => remove(d.id)}>
                              Delete
                            </button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button type="button" className="btn" aria-label={"Remove " + d.name} onClick={() => setConfirmId(d.id)}>
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {saved.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted empty">
                      Nothing saved yet. Upload a file above.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
