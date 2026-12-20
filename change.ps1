# change48.ps1 - Downloads Manager on the real backend (Admin, api mode)
#
# Problem: App Downloads still keeps the list in the browser and the files in IndexedDB (you had to copy each file into
#          saleproof-client\public\downloads by hand), but the API already has /downloads (list, add, edit, show / hide, delete,
#          file upload up to 500 MB) and Publish Center publishes the drafts.
# Fix: in NEXT_PUBLIC_AUTH_MODE=api the screen uses the server: list with search, status filter and paging (20 per page),
#      add a file (details, then the file as the request body) or a link, edit, show / hide, remove, and "Save file" reads it back.
#      A new download is a Draft until Publish Center publishes it. If a file is refused, the empty draft is removed again.
#      Demo mode keeps the old screen.
#
# Admin (Frontend\saleproof-admin):
#   NEW  src\lib\downloadsApi.ts                    small pure helpers (paths, request bodies, platform from a link)
#   NEW  tests\downloadsApi.test.mjs
#   NEW  src\components\DownloadsManagerApi.tsx
#   EDIT src\app\(dashboard)\downloads-manager\page.tsx   picks the right component by mode
#
# Needs change44 (apiFiles.ts) first. No new npm packages. No backup files are created. Safe to run twice.
# If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change48.ps1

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
$page = Join-Path $adm 'src\app\(dashboard)\downloads-manager\page.tsx'
foreach ($f in @($page, (Join-Path $adm 'src\lib\apiFiles.ts'), (Join-Path $adm 'src\lib\downloads.ts'), (Join-Path $adm 'src\lib\queries.ts'), (Join-Path $adm 'src\lib\useDebounce.ts'))) {
    if (-not (Test-Path -LiteralPath $f)) { Write-Host ('Missing file: ' + $f + ' (apply the earlier changes first)') -ForegroundColor Red; exit 1 }
}
$raw = [System.IO.File]::ReadAllText($page)
$crlf = $raw.Contains("`r`n")
$pageText = $raw.Replace("`r`n", "`n")
$already = $pageText.Contains('DownloadsManagerApi')
if (-not $already) {
    $imp = [regex]::Matches($pageText, '(?m)^import DownloadsManager from "@/components/DownloadsManager";[ \t]*$').Count
    $use = [regex]::Matches($pageText, '(?m)^([ \t]*)<DownloadsManager />[ \t]*$').Count
    if ($imp -ne 1 -or $use -ne 1) { Write-Host 'downloads-manager\page.tsx does not look as expected. Nothing changed.' -ForegroundColor Red; exit 1 }
}

# ---------- NEW src\lib\downloadsApi.ts ----------
$lib = @'
// Small pure helpers for Downloads Manager in api mode. No imports, so they can be unit tested with `node --test`.

export const DOWNLOADS_PAGE_SIZE = 20;
export type DownloadStatus = "" | "draft" | "published";
export type DlPlatform = "windows" | "android" | "ios" | "mac" | "linux" | "archive" | "other";

// One row of GET /downloads (the same shape the server's view() gives).
export type DownloadRow = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: DlPlatform;
  source: "file" | "link";
  fileName: string;
  originalName: string;
  size: number;
  url: string;
  hasFile: boolean;
  published: boolean;
  publishedAt: string | null;
  active: boolean;
  created: string;
  createdAt: string | null;
};

export const downloadsKeys = {
  all: ["downloads"] as const,
  list: (page: number, q = "", status: DownloadStatus = "") => ["downloads", "list", page, q, status] as const,
};

// GET /downloads?page=..&limit=..&sort=-createdAt[&search=..][&status=..]
export function downloadsPath(page: number, search: string, status: DownloadStatus, limit = DOWNLOADS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (status) p.set("status", status);
  return "/downloads?" + p.toString();
}

export const DOWNLOADS_PATH = "/downloads";
export const downloadPath = (id: string): string => "/downloads/" + encodeURIComponent(id);
export const downloadFilePath = (id: string): string => downloadPath(id) + "/file";

// The file is the request body. The name travels URL-encoded in a header, the browser's type in another.
export function downloadUploadHeaders(name: string, type: string): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/octet-stream", "x-file-name": encodeURIComponent(name) };
  if (type) h["x-file-type"] = type;
  return h;
}

const EXTS: Record<Exclude<DlPlatform, "other">, string[]> = {
  windows: ["exe", "msi", "msix", "appx", "bat"],
  android: ["apk", "aab", "xapk"],
  ios: ["ipa"],
  mac: ["dmg", "pkg", "app"],
  linux: ["deb", "rpm", "appimage", "run", "sh", "snap"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz"],
};

// Guess the platform of a link from its file name (the part before any ?query).
export function platformFromLink(link: string): DlPlatform {
  const clean = link.trim().split("?")[0].split("#")[0];
  const i = clean.lastIndexOf(".");
  const ext = i >= 0 ? clean.slice(i + 1).toLowerCase() : "";
  for (const p of Object.keys(EXTS) as Exclude<DlPlatform, "other">[]) if (EXTS[p].includes(ext)) return p;
  return "other";
}

export type DownloadForm = { title: string; desc: string; version: string; source: "file" | "link"; link: string; platform: DlPlatform | "auto" };

// POST /downloads. A file has no link and no platform (the server reads it from the file name).
export function createBody(f: DownloadForm): { title: string; desc: string; version: string; source: "file" | "link"; url?: string; platform?: DlPlatform } {
  const body: { title: string; desc: string; version: string; source: "file" | "link"; url?: string; platform?: DlPlatform } = {
    title: f.title.trim(),
    desc: f.desc.trim(),
    version: f.version.trim(),
    source: f.source,
  };
  if (f.source === "link") {
    body.url = f.link.trim();
    body.platform = f.platform === "auto" ? platformFromLink(f.link) : f.platform;
  }
  return body;
}

// PATCH /downloads/:id. Only what really changed. An empty object means there is nothing to save.
export function editBody(row: DownloadRow, f: DownloadForm): { title?: string; desc?: string; version?: string; url?: string; platform?: DlPlatform } {
  const out: { title?: string; desc?: string; version?: string; url?: string; platform?: DlPlatform } = {};
  if (f.title.trim() !== row.title) out.title = f.title.trim();
  if (f.desc.trim() !== row.desc) out.desc = f.desc.trim();
  if (f.version.trim() !== row.version) out.version = f.version.trim();
  if (row.source === "link") {
    if (f.link.trim() !== row.url) out.url = f.link.trim();
    const platform = f.platform === "auto" ? platformFromLink(f.link) : f.platform;
    if (platform !== row.platform) out.platform = platform;
  }
  return out;
}

export function statusLabel(row: { published: boolean; active: boolean }): "Draft" | "Visible" | "Hidden" {
  if (!row.published) return "Draft";
  return row.active ? "Visible" : "Hidden";
}

// Name for the file the admin saves from the server.
export function savedName(row: { originalName: string; fileName: string }): string {
  return row.originalName || row.fileName || "download";
}
'@

# ---------- NEW tests\downloadsApi.test.mjs ----------
$test = @'
import test from "node:test";
import assert from "node:assert/strict";
import {
  createBody,
  downloadFilePath,
  downloadPath,
  downloadUploadHeaders,
  downloadsPath,
  editBody,
  platformFromLink,
  savedName,
  statusLabel,
} from "../src/lib/downloadsApi.ts";

const form = { title: " App ", desc: "", version: "1.0", source: "link", link: " https://x.pk/app.apk?dl=1 ", platform: "auto" };
const row = { id: "a".repeat(24), title: "App", desc: "", version: "1.0", platform: "android", source: "link", fileName: "", originalName: "", size: 0, url: "https://x.pk/app.apk?dl=1", hasFile: false, published: false, publishedAt: null, active: true, created: "", createdAt: null };

test("paths match the backend routes", () => {
  assert.equal(downloadsPath(2, " tool ", "draft"), "/downloads?page=2&limit=20&sort=-createdAt&search=tool&status=draft");
  assert.equal(downloadsPath(0, "", ""), "/downloads?page=1&limit=20&sort=-createdAt");
  assert.equal(downloadPath("x"), "/downloads/x");
  assert.equal(downloadFilePath("x"), "/downloads/x/file");
});

test("upload headers encode the name and skip an empty type", () => {
  assert.deepEqual(downloadUploadHeaders("my app.exe", ""), { "Content-Type": "application/octet-stream", "x-file-name": "my%20app.exe" });
  assert.equal(downloadUploadHeaders("a.zip", "application/zip")["x-file-type"], "application/zip");
});

test("platformFromLink reads the file name and ignores the query", () => {
  assert.equal(platformFromLink("https://x.pk/App.EXE?x=.apk"), "windows");
  assert.equal(platformFromLink("https://x.pk/app.ipa"), "ios");
  assert.equal(platformFromLink("https://x.pk/page"), "other");
});

test("createBody: a link has url and platform, a file has neither", () => {
  assert.deepEqual(createBody(form), { title: "App", desc: "", version: "1.0", source: "link", url: "https://x.pk/app.apk?dl=1", platform: "android" });
  assert.deepEqual(createBody({ ...form, platform: "mac" }).platform, "mac");
  assert.deepEqual(createBody({ ...form, source: "file", link: "" }), { title: "App", desc: "", version: "1.0", source: "file" });
});

test("editBody keeps only real changes", () => {
  assert.deepEqual(editBody(row, { ...form, title: "App", link: row.url, platform: "android" }), {});
  assert.deepEqual(editBody(row, { ...form, title: "App 2", link: row.url, platform: "android" }), { title: "App 2" });
  assert.deepEqual(editBody(row, { ...form, link: "https://x.pk/app.exe" }), { url: "https://x.pk/app.exe", platform: "windows" });
  const file = { ...row, source: "file", url: "" };
  assert.deepEqual(editBody(file, { ...form, source: "file", link: "ignored", platform: "ios" }), {});
});

test("statusLabel and savedName", () => {
  assert.equal(statusLabel({ published: false, active: true }), "Draft");
  assert.equal(statusLabel({ published: true, active: true }), "Visible");
  assert.equal(statusLabel({ published: true, active: false }), "Hidden");
  assert.equal(savedName({ originalName: "My App.exe", fileName: "My-App.exe" }), "My App.exe");
  assert.equal(savedName({ originalName: "", fileName: "" }), "download");
});
'@

# ---------- NEW src\components\DownloadsManagerApi.tsx ----------
$comp = @'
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
          <span className="stat-icon"><Icon name="download" size={22} /></span>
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
            <button type="button" aria-pressed={source === "file"} className={"tab" + (source === "file" ? " active" : "")} onClick={() => { if (!editRow) setSource("file"); setError(""); }}>
              Upload file
            </button>
            <button type="button" aria-pressed={source === "link"} className={"tab" + (source === "link" ? " active" : "")} onClick={() => { if (!editRow) setSource("link"); setError(""); }}>
              External link
            </button>
          </div>
        </div>

        {!editable ? <p className="muted notice">Only Owners and Editors can add or change downloads.</p> : null}

        {source === "file" && editRow ? (
          <p className="muted notice">To replace the file itself, remove this download and add it again. Here you can change the title, version and description.</p>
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
              {file ? formatSize(file.size) + " - " + PLATFORM_LABEL[platformOf(file.name)] : ".exe, .apk, .ipa, .msi, .dmg, .zip or any other file, up to " + Math.round(maxBytes / (1024 * 1024)) + " MB"}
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
            <input id="dl-link" value={link} onChange={(ev) => { setLink(ev.target.value); setError(""); }} placeholder="https://example.com/app-setup.exe" />
          </div>
        )}

        <div className="shop-form">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="dl-title">Title</label>
              <input id="dl-title" value={title} onChange={(ev) => { setTitle(ev.target.value); setError(""); }} placeholder="SaleProof for Windows" />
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
                    <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="dl-desc">Short description (optional)</label>
            <input id="dl-desc" value={desc} onChange={(ev) => setDesc(ev.target.value)} placeholder="Install on Windows 10 or newer" />
          </div>
          {error ? <p role="alert" className="form-error">{error}</p> : null}
          {editRow ? <p className="muted"><button type="button" className="btn" onClick={resetForm}>Cancel edit</button></p> : null}
          <div className="pub-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" disabled={busy || !editable} onClick={() => void save()}>
              <Icon name="plus" size={18} /> {busy ? (source === "file" && !editRow ? "Uploading..." : "Saving...") : editRow ? "Save changes" : "Add download"}
            </button>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>All downloads</h3></div>
        <p className="muted notice">
          Files are stored on the server and the client site gets them from the API, so nothing needs copying. New downloads stay as Draft until you publish them in Publish Center.
          A live download keeps its file: for a new version, add a new download.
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
        {msg ? <p role="status" className="muted notice">{msg}</p> : null}
        {list.isError ? (
          <p>
            <span role="alert" className="form-error">{errorText(list.error, "Could not load the downloads.")}</span>{" "}
            <button type="button" className="btn" onClick={() => list.refetch()}>Try again</button>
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
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const label = statusLabel(d);
                return (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>{d.version ? " v" + d.version.replace(/^v/i, "") : ""}
                      <div className="muted pages-line">{d.source === "file" ? (d.hasFile ? d.originalName || d.fileName : "No file uploaded") : d.url}</div>
                    </td>
                    <td>{PLATFORM_LABEL[d.platform]}</td>
                    <td>{d.source === "file" ? formatSize(d.size) : "Link"}</td>
                    <td><span className={"badge " + (label === "Visible" ? "badge-published" : "badge-draft")}>{label}</span></td>
                    <td>
                      <div className="row-actions">
                        {confirmId === d.id ? (
                          <>
                            <button type="button" className="btn btn-danger" onClick={() => void remove(d)}>Delete</button>
                            <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn" disabled={!editable} onClick={() => startEdit(d)}>Edit</button>
                            {d.hasFile ? <button type="button" className="btn" onClick={() => void saveFile(d)}>Save file</button> : null}
                            <button type="button" className="btn" disabled={!editable} onClick={() => void toggle(d)}>{d.active ? "Hide" : "Show"}</button>
                            <button type="button" className="btn" disabled={!editable} aria-label={"Remove " + d.title} onClick={() => setConfirmId(d.id)}>Remove</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {list.isPending ? (
                <tr><td colSpan={5} className="muted empty" aria-busy="true">Loading downloads...</td></tr>
              ) : rows.length === 0 && !list.isError ? (
                <tr><td colSpan={5} className="muted empty">{search || status ? "No downloads match." : "No downloads yet. Add one above."}</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {list.data && list.data.pages > 1 ? (
          <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <span className="muted">Page {list.data.page} of {list.data.pages} ({list.data.total} downloads, {DOWNLOADS_PAGE_SIZE} per page)</span>
            <span style={{ display: "inline-flex", gap: 8 }}>
              <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
              <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </span>
          </div>
        ) : null}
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
Put (Join-Path $adm 'src\lib\downloadsApi.ts') $lib
Put (Join-Path $adm 'tests\downloadsApi.test.mjs') $test
Put (Join-Path $adm 'src\components\DownloadsManagerApi.tsx') $comp

if (-not $already) {
    $pageText = [regex]::Replace($pageText, '(?m)^import DownloadsManager from "@/components/DownloadsManager";[ \t]*$',
        "import DownloadsManager from `"@/components/DownloadsManager`";`nimport DownloadsManagerApi from `"@/components/DownloadsManagerApi`";")
    $pageText = [regex]::Replace($pageText, '(?m)^([ \t]*)<DownloadsManager />[ \t]*$',
        '$1{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <DownloadsManagerApi /> : <DownloadsManager />}')
    if ($crlf) { $pageText = $pageText.Replace("`n", "`r`n") }
    [System.IO.File]::WriteAllText($page, $pageText, $utf8)
    Write-Host '  edited src\app\(dashboard)\downloads-manager\page.tsx' -ForegroundColor Green
} else {
    Write-Host '  downloads-manager\page.tsx already updated' -ForegroundColor Yellow
}

# ---------- verify ----------
Push-Location $adm
try {
    Write-Host 'Running typecheck and tests...' -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'typecheck failed' }
    npm test
    if ($LASTEXITCODE -ne 0) { throw 'tests failed' }
    Write-Host 'change48 done. Set NEXT_PUBLIC_AUTH_MODE=api, open App Downloads, add a file or a link, then publish it in Publish Center.' -ForegroundColor Green
} finally { Pop-Location }