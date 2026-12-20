"use client";

// Downloads Manager on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as DownloadsManager (demo mode, saved in the
// browser), but details go to /downloads and files are stored by the server (no copying into saleproof-client any more).
// A new download is a draft until Publish Center makes it live.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { api } from "@/lib/api";
import { apiBlob, apiUpload } from "@/lib/apiFiles";
import { MAX_FILE_BYTES, PLATFORM_LABEL, checkDownload, formatSize, platformOf, type Platform } from "@/lib/downloads";
import {
  DOWNLOADS_PAGE_SIZE,
  DOWNLOADS_PATH,
  createBody,
  downloadFilePath,
  downloadPath,
  downloadUploadHeaders,
  downloadsKeys,
  downloadsPath,
  editBody,
  savedName,
  statusLabel,
  type DownloadRow,
  type DownloadStatus,
} from "@/lib/downloadsApi";
import { canEdit as roleCanEdit, useRole } from "@/lib/permissions";
import { keys, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { errorText } from "@/lib/usersApi";

type ListRes = {
  items: DownloadRow[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  stats: { total: number; published: number; drafts: number; active: number; bytes: number };
  maxBytes: number;
};

export default function DownloadsManagerApi() {
  const qc = useQueryClient();
  const editable = roleCanEdit(useRole());
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DownloadStatus>("");
  const [page, setPage] = useState(1);
  const [source, setSource] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("");
  const [desc, setDesc] = useState("");
  const [link, setLink] = useState("");
  const [platformSel, setPlatformSel] = useState<Platform | "auto">("auto");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<DownloadRow | null>(null);
  useEscape(confirmId !== null, () => setConfirmId(null));

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, status]);

  const list = useApiQuery<ListRes>(downloadsKeys.list(page, search, status), downloadsPath(page, search, status), { keepPrevious: true, staleTime: 10_000 });
  const rows = list.data?.items ?? [];
  const stats = list.data?.stats;
  const maxBytes = list.data?.maxBytes ?? MAX_FILE_BYTES;

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: downloadsKeys.all }), qc.invalidateQueries({ queryKey: keys.publish.all })]);

  function pickFile(f: File | null) {
    if (!f) return;
    if (f.size === 0) {
      setError(f.name + " is empty.");
      return;
    }
    if (f.size > maxBytes) {
      setError(f.name + " is over " + Math.round(maxBytes / (1024 * 1024)) + " MB. Use the External link option for very large files.");
      return;
    }
    setFile(f);
    setError("");
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  function resetForm() {
    setEditRow(null);
    setFile(null);
    setTitle("");
    setVersion("");
    setDesc("");
    setLink("");
    setPlatformSel("auto");
    setError("");
  }

  async function save() {
    const form = { title, desc, version, source, link, platform: platformSel };
    const err = checkDownload({ title, source, link, hasFile: file !== null || editRow !== null });
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      if (editRow) {
        const body = editBody(editRow, form);
        if (Object.keys(body).length > 0) await api(downloadPath(editRow.id), { method: "PATCH", body: JSON.stringify(body) });
        await refresh();
        setMsg(title.trim() + (Object.keys(body).length > 0 ? " was updated." : " had no changes."));
        resetForm();
      } else {
        const created = await api<{ download: DownloadRow }>(DOWNLOADS_PATH, { method: "POST", body: JSON.stringify(createBody(form)) });
        if (source === "file" && file) {
          try {
            await apiUpload("PUT", downloadFilePath(created.download.id), file, downloadUploadHeaders(file.name, file.type));
          } catch (e) {
            // No half-finished download: remove the empty one, then show why the file was refused.
            await api<void>(downloadPath(created.download.id), { method: "DELETE" }).catch(() => undefined);
            await refresh();
            setError(errorText(e, "The file could not be uploaded."));
            setBusy(false);
            return;
          }
        }
        await refresh();
        setMsg(title.trim() + " added as a draft. Publish it in Publish Center to show it on the client site.");
        resetForm();
      }
    } catch (e) {
      setError(errorText(e, "Could not save this download."));
    }
    setBusy(false);
  }

  function startEdit(d: DownloadRow) {
    setEditRow(d);
    setSource(d.source);
    setFile(null);
    setTitle(d.title);
    setVersion(d.version);
    setDesc(d.desc);
    setLink(d.url);
    setPlatformSel(d.platform);
    setError("");
    setMsg("");
    setConfirmId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveFile(d: DownloadRow) {
    try {
      const blob = await apiBlob(downloadFilePath(d.id));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = savedName(d);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setMsg(errorText(e, "Could not get the file."));
    }
  }

  async function toggle(d: DownloadRow) {
    try {
      await api(downloadPath(d.id), { method: "PATCH", body: JSON.stringify({ active: !d.active }) });
      await refresh();
    } catch (e) {
      setMsg(errorText(e, "Could not change this download."));
    }
  }

  async function remove(d: DownloadRow) {
    try {
      await api<void>(downloadPath(d.id), { method: "DELETE" });
      await refresh();
      setConfirmId(null);
      if (editRow?.id === d.id) resetForm();
      setMsg(d.title + " removed.");
    } catch (e) {
      setMsg(errorText(e, "Could not remove this download."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon">
            <Icon name="download" size={22} />
          </span>
          <div className="stat-value">{stats?.total ?? 0}</div>
          <div className="stat-label">Total downloads</div>
        </div>
        <MiniStat label="Live on client" value={String(stats?.published ?? 0)} icon="eye" variant="plain" tone="light" />
        <MiniStat label="Waiting to publish" value={String(stats?.drafts ?? 0)} icon="clock" variant="plain" tone="light" />
        <MiniStat label="Uploaded size" value={formatSize(stats?.bytes ?? 0)} icon="database" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>{editRow ? "Edit download" : "Add a download"}</h3>
          <div className="tabs">
            <button
              type="button"
              aria-pressed={source === "file"}
              className={"tab" + (source === "file" ? " active" : "")}
              onClick={() => {
                if (!editRow) setSource("file");
                setError("");
              }}
            >
              Upload file
            </button>
            <button
              type="button"
              aria-pressed={source === "link"}
              className={"tab" + (source === "link" ? " active" : "")}
              onClick={() => {
                if (!editRow) setSource("link");
                setError("");
              }}
            >
              External link
            </button>
          </div>
        </div>

        {!editable ? <p className="muted notice">Only Owners and Editors can add or change downloads.</p> : null}

        {source === "file" && editRow ? (
          <p className="muted notice">
            To replace the file itself, remove this download and add it again. Here you can change the title, version and description.
          </p>
        ) : source === "file" ? (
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
              pickFile(ev.dataTransfer.files[0] ?? null);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>{file ? file.name : "Drop a file here or click to browse"}</strong>
            <span className="muted">
              {file
                ? formatSize(file.size) + " - " + PLATFORM_LABEL[platformOf(file.name)]
                : ".exe, .apk, .ipa, .msi, .dmg, .zip or any other file, up to " + Math.round(maxBytes / (1024 * 1024)) + " MB"}
            </span>
            <input
              type="file"
              className="sr-only"
              disabled={!editable}
              onChange={(ev) => {
                pickFile(ev.target.files?.[0] ?? null);
                ev.target.value = "";
              }}
            />
          </label>
        ) : (
          <div className="field">
            <label htmlFor="dl-link">File link (Google Drive, GitHub Releases, S3, your server...)</label>
            <input
              id="dl-link"
              value={link}
              onChange={(ev) => {
                setLink(ev.target.value);
                setError("");
              }}
              placeholder="https://example.com/app-setup.exe"
            />
          </div>
        )}

        <div className="shop-form">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="dl-title">Title</label>
              <input
                id="dl-title"
                value={title}
                onChange={(ev) => {
                  setTitle(ev.target.value);
                  setError("");
                }}
                placeholder="SaleProof for Windows"
              />
            </div>
            <div className="field">
              <label htmlFor="dl-version">Version (optional)</label>
              <input id="dl-version" value={version} onChange={(ev) => setVersion(ev.target.value)} placeholder="1.0.0" />
            </div>
            {source === "link" ? (
              <div className="field">
                <label htmlFor="dl-platform">Platform</label>
                <select id="dl-platform" className="select-input" value={platformSel} onChange={(ev) => setPlatformSel(ev.target.value as Platform | "auto")}>
                  <option value="auto">Auto-detect from the link</option>
                  {(Object.keys(PLATFORM_LABEL) as Platform[]).map((p) => (
                    <option key={p} value={p}>
                      {PLATFORM_LABEL[p]}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="dl-desc">Short description (optional)</label>
            <input id="dl-desc" value={desc} onChange={(ev) => setDesc(ev.target.value)} placeholder="Install on Windows 10 or newer" />
          </div>
          {error ? (
            <p role="alert" className="form-error">
              {error}
            </p>
          ) : null}
          {editRow ? (
            <p className="muted">
              <button type="button" className="btn" onClick={resetForm}>
                Cancel edit
              </button>
            </p>
          ) : null}
          <div className="pub-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" disabled={busy || !editable} onClick={() => void save()}>
              <Icon name="plus" size={18} /> {busy ? (source === "file" && !editRow ? "Uploading..." : "Saving...") : editRow ? "Save changes" : "Add download"}
            </button>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <h3>All downloads</h3>
        </div>
        <p className="muted notice">
          Files are stored on the server and the client site gets them from the API, so nothing needs copying. New downloads stay as Draft until you publish
          them in Publish Center. A live download keeps its file: for a new version, add a new download.
        </p>
        <div className="content-toolbar">
          <label className="search content-search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Search downloads..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
          </label>
          <select className="select-input select-sm" value={status} onChange={(ev) => setStatus(ev.target.value as DownloadStatus)} aria-label="Status">
            <option value="">All</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </div>
        {msg ? (
          <p role="status" className="muted notice">
            {msg}
          </p>
        ) : null}
        {list.isError ? (
          <p>
            <span role="alert" className="form-error">
              {errorText(list.error, "Could not load the downloads.")}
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
                <th>Download</th>
                <th>Platform</th>
                <th>Size</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const label = statusLabel(d);
                return (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>
                      {d.version ? " v" + d.version.replace(/^v/i, "") : ""}
                      <div className="muted pages-line">{d.source === "file" ? (d.hasFile ? d.originalName || d.fileName : "No file uploaded") : d.url}</div>
                    </td>
                    <td>{PLATFORM_LABEL[d.platform]}</td>
                    <td>{d.source === "file" ? formatSize(d.size) : "Link"}</td>
                    <td>
                      <span className={"badge " + (label === "Visible" ? "badge-published" : "badge-draft")}>{label}</span>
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
                            <button type="button" className="btn" disabled={!editable} onClick={() => startEdit(d)}>
                              Edit
                            </button>
                            {d.hasFile ? (
                              <button type="button" className="btn" onClick={() => void saveFile(d)}>
                                Save file
                              </button>
                            ) : null}
                            <button type="button" className="btn" disabled={!editable} onClick={() => void toggle(d)}>
                              {d.active ? "Hide" : "Show"}
                            </button>
                            <button type="button" className="btn" disabled={!editable} aria-label={"Remove " + d.title} onClick={() => setConfirmId(d.id)}>
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {list.isPending ? (
                <tr>
                  <td colSpan={5} className="muted empty" aria-busy="true">
                    Loading downloads...
                  </td>
                </tr>
              ) : rows.length === 0 && !list.isError ? (
                <tr>
                  <td colSpan={5} className="muted empty">
                    {search || status ? "No downloads match." : "No downloads yet. Add one above."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {list.data && list.data.pages > 1 ? (
          <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <span className="muted">
              Page {list.data.page} of {list.data.pages} ({list.data.total} downloads, {DOWNLOADS_PAGE_SIZE} per page)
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
    </>
  );
}
