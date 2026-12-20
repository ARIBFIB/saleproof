# change44.ps1 - Admin: Media Library now works on the real backend (module 5 on the screen side)
#
# Before: the Media Library screen kept its list in localStorage and its files in the browser (IndexedDB).
# Now (when NEXT_PUBLIC_AUTH_MODE=api): list, search, filter, paging, upload, preview, download and delete go to /media.
# The old browser version stays and is still used in demo mode.
#
# What it changes (Frontend\saleproof-admin):
#   NEW  src\lib\mediaApi.ts                    small pure helpers (list address, upload headers, keys)
#   NEW  src\lib\apiFiles.ts                    sends a real file as the body and reads a file back as a Blob (with the sign-in header)
#   NEW  src\components\MediaLibraryApi.tsx     the screen in api mode
#   NEW  tests\mediaApi.test.mjs                tests for the helpers
#   EDIT src\app\(dashboard)\media-library\page.tsx   api mode shows MediaLibraryApi, demo mode shows MediaLibrary
#
# Needs: saleproof-api running (module 5 and change43) and  NEXT_PUBLIC_AUTH_MODE=api  in the admin .env.local
# No backup files are created. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change44.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find saleproof-admin ----
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$adm = $null
foreach ($start in @($here, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $adm) {
        $try = Join-Path $d 'Frontend\saleproof-admin'
        if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $adm = $try }
        $d = Split-Path -Parent $d
    }
}
if (-not $adm) { Write-Host 'Could not find Frontend\saleproof-admin. Put this script inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Admin: ' + $adm) -ForegroundColor Cyan

function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

# ---- 1. new files ----
$files = [ordered]@{}
$files['src\lib\mediaApi.ts'] = @'
// Small pure helpers for the Media Library in api mode. No imports, so they can be unit tested with `node --test`.

export const MEDIA_PAGE_SIZE = 24;
export type MediaTab = "All" | "Images" | "Documents" | "Other";

const KIND_OF_TAB = { Images: "image", Documents: "doc", Other: "other" } as const;

// Query keys for this screen. A change (upload, delete) refreshes everything under mediaKeys.all.
export const mediaKeys = {
  all: ["media"] as const,
  list: (page: number, q = "", tab: MediaTab = "All") => ["media", "list", page, q, tab] as const,
};

// GET /media?page=..&limit=..&sort=-createdAt[&search=..][&kind=..]
export function mediaPath(page: number, search: string, tab: MediaTab, limit = MEDIA_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (tab !== "All") p.set("kind", KIND_OF_TAB[tab]);
  return "/media?" + p.toString();
}

// The file itself (needs the sign-in header, so the screen reads it as a Blob and not through <img src>).
export function mediaFilePath(id: string): string {
  return "/media/" + id + "/file";
}

// The upload sends the file as the request body. The name travels URL-encoded in a header, the browser's type in another.
// The content type is always octet-stream, so the server never tries to read the body as JSON or text.
export function mediaUploadHeaders(name: string, type: string): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/octet-stream", "x-file-name": encodeURIComponent(name) };
  if (type) h["x-file-type"] = type;
  return h;
}

// Text for a file the screen will not even send. The server checks again.
export function uploadProblem(file: { name: string; size: number }, maxBytes: number): string {
  if (file.size === 0) return file.name + " (empty file)";
  if (file.size > maxBytes) return file.name + " (over " + Math.round(maxBytes / (1024 * 1024)) + " MB)";
  return "";
}
'@
$files['src\lib\apiFiles.ts'] = @'
import { clearSession, getSession } from "@/lib/session";
import { ApiError, detailFrom, friendlyMessage, parseBody } from "@/lib/http";

// Calls that api() in src/lib/api.ts cannot make: sending a real file as the body, and reading a file back as a Blob.
// Same sign-in header, same friendly errors, longer time limits.
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const READ_TIMEOUT_MS = 60 * 1000;

let leaving = false;

async function call(method: string, path: string, body: Blob | undefined, headers: Record<string, string>, timeoutMs: number): Promise<Response> {
  const token = getSession()?.token;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method,
      body,
      signal: timeout.signal,
      headers: { ...(token && token !== "demo" ? { Authorization: "Bearer " + token } : {}), ...headers },
    });
    if (res.status === 401 && typeof window !== "undefined" && !leaving) {
      leaving = true;
      clearSession();
      window.location.assign("/login?expired=1");
    }
    if (!res.ok) {
      console.warn("API " + res.status + " " + path);
      const text = await res.text().catch(() => "");
      throw new ApiError(res.status, friendlyMessage(res.status), detailFrom(res.status, text));
    }
    return res;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") throw new ApiError(0, friendlyMessage(0));
    throw new ApiError(-1, friendlyMessage(-1));
  } finally {
    clearTimeout(timer);
  }
}

// The request body IS the file (see POST /media in saleproof-api).
export async function apiUpload<T>(method: "POST" | "PUT", path: string, file: Blob, headers: Record<string, string>): Promise<T> {
  const res = await call(method, path, file, headers, UPLOAD_TIMEOUT_MS);
  return parseBody<T>(await res.text());
}

export async function apiBlob(path: string): Promise<Blob> {
  const res = await call("GET", path, undefined, {}, READ_TIMEOUT_MS);
  return res.blob();
}
'@
$files['src\components\MediaLibraryApi.tsx'] = @'
"use client";

// Media Library on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as MediaLibrary (demo mode, saved in the
// browser), but the list, search, paging, upload and delete all go to /media, and the files live on the server.
// Pictures need the sign-in header, so they are read as a Blob and shown from a temporary browser link.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { apiBlob, apiUpload } from "@/lib/apiFiles";
import { MAX_BYTES, extOf, formatSize, tone, type Media } from "@/lib/media";
import { MEDIA_PAGE_SIZE, mediaFilePath, mediaKeys, mediaPath, mediaUploadHeaders, uploadProblem, type MediaTab } from "@/lib/mediaApi";
import { useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useDebounce } from "@/lib/useDebounce";
import { errorText } from "@/lib/usersApi";

const TABS: MediaTab[] = ["All", "Images", "Documents", "Other"];

type ListRes = {
  items: Media[];
  page: number;
  limit: number;
  total: number;
  pages: number;
  stats: { total: number; images: number; docs: number; other: number; bytes: number };
  maxBytes: number;
};

// Reads one stored picture and gives a temporary link for <img>. The link is released when the picture goes away.
function useFileUrl(id: string, on: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let made: string | null = null;
    apiBlob(mediaFilePath(id))
      .then((b) => {
        if (!alive) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => {
        /* the placeholder stays */
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, on]);
  return url;
}

// key={m.id} where it is used, so a new file always starts clean.
function Thumb({ m }: { m: Media }) {
  const url = useFileUrl(m.id, m.kind === "image");
  if (m.kind === "image" && url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={m.name} className="media-img" loading="lazy" decoding="async" />;
  }
  return (
    <div className="media-ph" style={{ background: tone(m.name) }}>
      <Icon name={m.kind === "image" ? "image" : m.kind === "doc" ? "type" : "layout"} size={26} />
      <span>{extOf(m.name)}</span>
    </div>
  );
}

export default function MediaLibraryApi() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<MediaTab>("All");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEscape(confirmDel, () => setConfirmDel(false));
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  const search = useDebounce(query.trim(), 300);
  useEffect(() => setPage(1), [search, tab]);

  const list = useApiQuery<ListRes>(mediaKeys.list(page, search, tab), mediaPath(page, search, tab), { keepPrevious: true, staleTime: 10_000 });
  const remove = useApiMutation<void, { id: string }>("DELETE", (b) => "/media/" + b.id, { invalidate: [mediaKeys.all] });

  const rows = list.data?.items ?? [];
  const stats = list.data?.stats;
  const maxBytes = list.data?.maxBytes ?? MAX_BYTES;
  const current = rows.find((m) => m.id === selected) ?? null;

  // One file after the other, so the server is never flooded. A file the server refuses does not stop the others.
  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0 || uploading) return;
    setUploading(true);
    setMsg("");
    let added = 0;
    let firstId: string | null = null;
    const skipped: string[] = [];
    try {
      for (const f of Array.from(files)) {
        const problem = uploadProblem(f, maxBytes);
        if (problem) {
          skipped.push(problem);
          continue;
        }
        try {
          const res = await apiUpload<{ media: Media }>("POST", "/media", f, mediaUploadHeaders(f.name, f.type));
          added += 1;
          if (!firstId) firstId = res.media.id;
        } catch (e) {
          skipped.push(f.name + " (" + errorText(e, "could not be uploaded") + ")");
        }
      }
      await qc.invalidateQueries({ queryKey: mediaKeys.all });
    } finally {
      setUploading(false);
    }
    if (firstId) {
      setSelected(firstId);
      setConfirmDel(false);
    }
    const parts: string[] = [];
    if (added > 0) parts.push(added + " file" + (added === 1 ? "" : "s") + " uploaded.");
    if (skipped.length > 0) parts.push("Skipped: " + skipped.join(", ") + ".");
    setMsg(parts.join(" "));
  }

  async function removeFile(m: Media) {
    try {
      await remove.mutateAsync({ id: m.id });
      setSelected(null);
      setConfirmDel(false);
      setMsg(m.name + " deleted.");
    } catch (e) {
      setMsg(errorText(e, "Could not delete this file."));
    }
  }

  async function download(m: Media) {
    try {
      const url = URL.createObjectURL(await apiBlob(mediaFilePath(m.id)));
      const a = document.createElement("a");
      a.href = url;
      a.download = m.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setMsg(errorText(e, "Could not download this file."));
    }
  }

  return (
    <>
      <div className="berry-top">
        <div className="stat-card stat-purple">
          <span className="stat-icon"><Icon name="image" size={22} /></span>
          <div className="stat-value">{stats ? stats.total : "-"}</div>
          <div className="stat-label">Total files</div>
        </div>
        <MiniStat label="Images" value={stats ? String(stats.images) : "-"} icon="image" variant="plain" tone="light" />
        <MiniStat label="Storage used" value={stats ? formatSize(stats.bytes) : "-"} icon="database" variant="plain" tone="dark" />
      </div>

      <div className="media-layout">
        <div className="card">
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
              void addFiles(ev.dataTransfer.files);
            }}
          >
            <Icon name="upload" size={26} />
            <strong>{uploading ? "Uploading..." : "Drop files here or click to browse"}</strong>
            <span className="muted">Images, PDF, documents or any file, up to {Math.round(maxBytes / (1024 * 1024))} MB each. Installers (.exe, .apk, .ipa) go in App Downloads.</span>
            <input
              type="file"
              multiple
              disabled={uploading}
              className="sr-only"
              onChange={(ev) => {
                void addFiles(ev.target.files);
                ev.target.value = "";
              }}
            />
          </label>

          <div className="content-toolbar" style={{ marginTop: 18 }}>
            <label className="search content-search">
              <Icon name="search" size={18} />
              <input type="search" placeholder="Search files..." value={query} onChange={(ev) => setQuery(ev.target.value)} />
            </label>
            <div className="tabs">
              {TABS.map((t) => (
                <button key={t} type="button" aria-pressed={tab === t} className={"tab" + (tab === t ? " active" : "")} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {msg ? <p role="status" className="muted notice">{msg}</p> : null}

          {list.isPending ? (
            <p className="muted empty">Loading files...</p>
          ) : list.isError ? (
            <p className="muted empty" role="alert">{errorText(list.error, "Could not load the files.")}</p>
          ) : rows.length === 0 ? (
            <p className="muted empty">No files match.</p>
          ) : (
            <div className="media-grid">
              {rows.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={"media-item" + (selected === m.id ? " active" : "")}
                  onClick={() => {
                    setSelected(m.id);
                    setConfirmDel(false);
                  }}
                >
                  <div className="media-thumb"><Thumb key={m.id} m={m} /></div>
                  <span className="media-name">{m.name}</span>
                  <span className="media-meta">{formatSize(m.size)}</span>
                </button>
              ))}
            </div>
          )}

          {list.data && list.data.pages > 1 ? (
            <div className="pub-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted">Page {list.data.page} of {list.data.pages} ({list.data.total} files, {MEDIA_PAGE_SIZE} per page)</span>
              <span style={{ display: "inline-flex", gap: 8 }}>
                <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
                <button type="button" className="btn" disabled={page >= list.data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </span>
            </div>
          ) : null}
        </div>

        <div className="card media-side">
          <div className="card-head"><h3>File details</h3></div>
          {current ? (
            <>
              <div className="media-preview"><Thumb key={current.id} m={current} /></div>
              <strong className="media-fname">{current.name}</strong>
              <dl className="media-info">
                <dt>Type</dt>
                <dd>{extOf(current.name)} {current.kind === "image" ? "image" : current.kind === "doc" ? "document" : "file"}</dd>
                <dt>Size</dt>
                <dd>{formatSize(current.size)}</dd>
                <dt>Uploaded</dt>
                <dd>{current.date}</dd>
              </dl>
              <div className="pub-actions">
                {confirmDel ? (
                  <>
                    <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => void removeFile(current)}>Delete file</button>
                    <button type="button" className="btn" autoFocus onClick={() => setConfirmDel(false)}>Cancel</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn" onClick={() => void download(current)}>Download</button>
                    <button type="button" className="btn" onClick={() => setConfirmDel(true)}>Delete</button>
                  </>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Select a file to see its details.</p>
          )}
        </div>
      </div>
    </>
  );
}
'@
$files['tests\mediaApi.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { mediaFilePath, mediaKeys, mediaPath, mediaUploadHeaders, uploadProblem } from "../src/lib/mediaApi.ts";

test("mediaPath builds the list address with paging, search and kind", () => {
  assert.equal(mediaPath(1, "", "All"), "/media?page=1&limit=24&sort=-createdAt");
  assert.equal(mediaPath(3, " logo ", "Images"), "/media?page=3&limit=24&sort=-createdAt&search=logo&kind=image");
  assert.equal(mediaPath(0, "", "Documents"), "/media?page=1&limit=24&sort=-createdAt&kind=doc");
  assert.equal(mediaPath(2, "a&b", "Other", 5), "/media?page=2&limit=5&sort=-createdAt&search=a%26b&kind=other");
});

test("mediaFilePath and mediaKeys", () => {
  assert.equal(mediaFilePath("abc"), "/media/abc/file");
  assert.deepEqual(mediaKeys.all, ["media"]);
  assert.deepEqual(mediaKeys.list(2, "x", "Images"), ["media", "list", 2, "x", "Images"]);
});

test("mediaUploadHeaders encodes the name, keeps octet-stream and skips an empty type", () => {
  const h = mediaUploadHeaders("Shop Front (1).png", "image/png");
  assert.equal(h["Content-Type"], "application/octet-stream");
  assert.equal(decodeURIComponent(h["x-file-name"]), "Shop Front (1).png");
  assert.equal(h["x-file-type"], "image/png");
  assert.equal("x-file-type" in mediaUploadHeaders("a.bin", ""), false);
  assert.equal(decodeURIComponent(mediaUploadHeaders("\u0633\u06cc\u0644.png", "")["x-file-name"]), "\u0633\u06cc\u0644.png");
});

test("uploadProblem refuses empty and too big files only", () => {
  const MB = 1024 * 1024;
  assert.equal(uploadProblem({ name: "a.png", size: 10 }, 25 * MB), "");
  assert.equal(uploadProblem({ name: "a.png", size: 0 }, 25 * MB), "a.png (empty file)");
  assert.equal(uploadProblem({ name: "big.pdf", size: 26 * MB }, 25 * MB), "big.pdf (over 25 MB)");
  assert.equal(uploadProblem({ name: "ok.pdf", size: 25 * MB }, 25 * MB), "");
});
'@

# ---- 2. page edit (checked first, written later) ----
$pagePath = Join-Path $adm 'src\app\(dashboard)\media-library\page.tsx'
if (-not (Test-Path -LiteralPath $pagePath)) { Write-Host ('Missing file: ' + $pagePath) -ForegroundColor Red; exit 1 }
$page = Read-Lf $pagePath
$pageText = $page.text
$pageDone = $pageText.Contains('MediaLibraryApi')
if (-not $pageDone) {
    $impOld = 'import MediaLibrary from "@/components/MediaLibrary";'
    $useOld = '<MediaLibrary />'
    $impNew = $impOld + "`n" + 'import MediaLibraryApi from "@/components/MediaLibraryApi";'
    $useNew = '{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <MediaLibraryApi /> : <MediaLibrary />}'
    $nImp = Count-Of $pageText $impOld
    $nUse = Count-Of $pageText $useOld
    if ($nImp -ne 1 -or $nUse -ne 1) {
        Write-Host 'media-library\page.tsx does not look as expected. NOTHING was changed.' -ForegroundColor Red
        Write-Host ('  import line found: ' + $nImp + ' time(s) (need 1)   <MediaLibrary /> found: ' + $nUse + ' time(s) (need 1)') -ForegroundColor Yellow
        Write-Host '  Your file (send this to me):' -ForegroundColor Yellow
        $pageText -split "`n" | ForEach-Object { Write-Host ('    ' + $_) }
        exit 1
    }
    $pageText = $pageText.Replace($impOld, $impNew).Replace($useOld, $useNew)
}

# ---- 3. write ----
foreach ($rel in $files.Keys) {
    $target = Join-Path $adm $rel
    $dir = Split-Path -Parent $target
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    Write-Text $target (($files[$rel].Replace("`r`n", "`n")) + "`n") $false
    Write-Host ('  wrote ' + $rel) -ForegroundColor Green
}
if (-not $pageDone) { Write-Text $pagePath $pageText $page.crlf; Write-Host '  edited media-library\page.tsx' -ForegroundColor Green }
else { Write-Host '  media-library\page.tsx already changed' -ForegroundColor Yellow }

# ---- 4. check ----
Push-Location $adm
try {
    Write-Host "`nRunning typecheck ..." -ForegroundColor Cyan
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'npm run typecheck failed' }
    Write-Host "`nRunning tests ..." -ForegroundColor Cyan
    & npm test
    if ($LASTEXITCODE -ne 0) { throw 'npm test failed' }
}
finally { Pop-Location }

Write-Host "`nDone. Media Library uses the backend when NEXT_PUBLIC_AUTH_MODE=api." -ForegroundColor Green
Write-Host 'Try it: start saleproof-api, then in saleproof-admin run  npm run dev  and open /media-library (sign in as an Editor or Owner to upload).' -ForegroundColor Cyan