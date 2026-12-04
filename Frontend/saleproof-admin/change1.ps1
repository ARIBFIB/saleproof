# SaleProof Admin - change22.ps1  (New module: Backup & Restore - export/import all admin data as one JSON file)
# Run from the saleproof-admin folder:  .\change22.ps1
# Only touches saleproof-admin.
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ("_backup\change22-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$plan = @{}
$newFiles = @{}
$problems = @()

function Add-Patch([string]$rel, [string]$marker, [object[]]$pairs) {
  $full = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $full)) { $script:problems += "$rel : file not found"; return }
  $raw = [System.IO.File]::ReadAllText($full)
  if ($raw.Contains($marker)) { Write-Host "  [skip] $rel already patched" -ForegroundColor DarkGray; return }
  $text = $raw.Replace("`r`n", "`n")
  $bad = $false
  foreach ($p in $pairs) {
    $old = [string]$p[0]
    $new = [string]$p[1]
    if ($old -eq "") { $text = $text + $new; continue }
    $count = ($text.Split([string[]]@($old), [System.StringSplitOptions]::None)).Length - 1
    if ($count -ne 1) { $script:problems += "$rel : expected 1 match, found $count : $old"; $bad = $true; continue }
    $text = $text.Replace($old, $new)
  }
  if ($bad) { return }
  if ($raw.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
  $script:plan[$rel] = $text
}

function Add-NewFile([string]$rel, [string]$content) {
  $full = Join-Path $root $rel
  if (Test-Path -LiteralPath $full) { Write-Host "  [skip] $rel already exists" -ForegroundColor DarkGray; return }
  $script:newFiles[$rel] = $content.Replace("`r`n", "`n").Replace("`n", "`r`n")
}

Write-Host "=== change22: Backup & Restore module ===" -ForegroundColor Cyan
$nf0 = @'
// Backup and restore of everything the admin keeps in this browser.
// Not included on purpose: login session, login lock, sidebar state and Integrations (they hold credentials).

import { putFile } from "@/lib/downloads";
import { putMediaFile } from "@/lib/media";

export const BACKUP_PREFIX = "sp-admin-";
export const SKIP_KEYS = ["sp-admin-session", "sp-admin-login-lock", "sp-admin-nav-collapsed", "sp-admin-integrations"];
export const MAX_FILES_TOTAL = 60 * 1024 * 1024;

const DL_DB = "sp-admin-download-files";
const MEDIA_DB = "sp-admin-media-files";

export type FilePack = Record<string, { type: string; data: string }>;
export type BackupFile = {
  app: "saleproof-admin";
  version: 1;
  created: string;
  data: Record<string, string>;
  files?: { downloads: FilePack; media: FilePack };
};

function wanted(key: string): boolean {
  return key.startsWith(BACKUP_PREFIX) && !SKIP_KEYS.includes(key);
}

export function collectData(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !wanted(k)) continue;
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
  } catch {
    /* storage blocked */
  }
  return out;
}

export function storageInfo(): { keys: number; bytes: number } {
  const data = collectData();
  let bytes = 0;
  for (const [k, v] of Object.entries(data)) bytes += k.length + v.length;
  return { keys: Object.keys(data).length, bytes };
}

function allFrom(dbName: string): Promise<{ key: string; blob: Blob }[]> {
  return new Promise((resolve) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("files");
    };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction("files", "readonly");
        const store = tx.objectStore("files");
        const keys = store.getAllKeys();
        const vals = store.getAll();
        tx.oncomplete = () => {
          db.close();
          const out: { key: string; blob: Blob }[] = [];
          keys.result.forEach((k, i) => {
            const v: unknown = vals.result[i];
            if (v instanceof Blob) out.push({ key: String(k), blob: v });
          });
          resolve(out);
        };
        tx.onerror = () => {
          db.close();
          resolve([]);
        };
        tx.onabort = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    };
  });
}

function toDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

function toBlob(url: string): Blob | null {
  const i = url.indexOf(",");
  if (i < 0) return null;
  try {
    const bin = atob(url.slice(i + 1));
    const arr = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
    const m = /^data:([^;,]+)/.exec(url.slice(0, i));
    return new Blob([arr], { type: m ? m[1] : "application/octet-stream" });
  } catch {
    return null;
  }
}

async function pack(list: { key: string; blob: Blob }[]): Promise<FilePack> {
  const out: FilePack = {};
  for (const f of list) out[f.key] = { type: f.blob.type, data: await toDataUrl(f.blob) };
  return out;
}

export async function buildBackup(includeFiles: boolean): Promise<{ backup: BackupFile; fileCount: number; filesSkipped: boolean }> {
  const backup: BackupFile = { app: "saleproof-admin", version: 1, created: new Date().toISOString(), data: collectData() };
  let fileCount = 0;
  let filesSkipped = false;
  if (includeFiles) {
    const dl = await allFrom(DL_DB);
    const md = await allFrom(MEDIA_DB);
    const total = [...dl, ...md].reduce((sum, f) => sum + f.blob.size, 0);
    if (total > MAX_FILES_TOTAL) {
      filesSkipped = true;
    } else {
      backup.files = { downloads: await pack(dl), media: await pack(md) };
      fileCount = dl.length + md.length;
    }
  }
  return { backup, fileCount, filesSkipped };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseBackup(text: string): { ok: true; backup: BackupFile } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a valid JSON file." };
  }
  if (!isObj(raw) || raw.app !== "saleproof-admin" || raw.version !== 1 || !isObj(raw.data)) {
    return { ok: false, error: "This is not a SaleProof admin backup file." };
  }
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.data)) {
    if (wanted(k) && typeof v === "string") data[k] = v;
  }
  if (Object.keys(data).length === 0) return { ok: false, error: "The backup has no data to restore." };
  const backup: BackupFile = { app: "saleproof-admin", version: 1, created: String(raw.created ?? ""), data };
  const f = raw.files;
  if (isObj(f) && isObj(f.downloads) && isObj(f.media)) {
    backup.files = { downloads: f.downloads as FilePack, media: f.media as FilePack };
  }
  return { ok: true, backup };
}

const COUNTED: { key: string; label: string }[] = [
  { key: "sp-admin-shops", label: "Shops" },
  { key: "sp-admin-ads", label: "Ads" },
  { key: "sp-admin-downloads", label: "Downloads" },
  { key: "sp-admin-media", label: "Media files" },
  { key: "sp-admin-datasets", label: "Data sets" },
  { key: "sp-admin-users", label: "Admin users" },
];

export function summarize(b: BackupFile): { label: string; count: number }[] {
  const out: { label: string; count: number }[] = [];
  for (const c of COUNTED) {
    const v = b.data[c.key];
    if (v === undefined) continue;
    try {
      const list: unknown = JSON.parse(v);
      if (Array.isArray(list)) out.push({ label: c.label, count: list.length });
    } catch {
      /* skip unreadable */
    }
  }
  return out;
}

// Writes every saved key from the backup (keys that are not in the backup stay as they are).
export function restoreData(b: BackupFile): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    try {
      localStorage.setItem(k, v);
      n += 1;
    } catch {
      /* storage full */
    }
  }
  return n;
}

export async function restoreFiles(b: BackupFile): Promise<number> {
  if (!b.files) return 0;
  let n = 0;
  for (const [id, f] of Object.entries(b.files.downloads)) {
    const blob = typeof f?.data === "string" ? toBlob(f.data) : null;
    if (blob && (await putFile(id, blob))) n += 1;
  }
  for (const [id, f] of Object.entries(b.files.media)) {
    const blob = typeof f?.data === "string" ? toBlob(f.data) : null;
    if (blob && (await putMediaFile(id, blob))) n += 1;
  }
  return n;
}
'@
Add-NewFile "src\lib\backup.ts" $nf0
$nf1 = @'
"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MiniStat from "@/components/MiniStat";
import { useEscape } from "@/lib/a11y";
import { buildBackup, parseBackup, restoreData, restoreFiles, storageInfo, summarize, type BackupFile } from "@/lib/backup";
import { formatSize } from "@/lib/downloads";

export default function BackupRestore() {
  const [info, setInfo] = useState({ keys: 0, bytes: 0 });
  const [withFiles, setWithFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState<BackupFile | null>(null);
  const [loadedName, setLoadedName] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEscape(confirm, () => setConfirm(false));

  useEffect(() => {
    setInfo(storageInfo());
  }, []);

  async function make() {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const r = await buildBackup(withFiles);
      const text = JSON.stringify(r.backup);
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "saleproof-admin-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMsg(
        "Backup saved (" + formatSize(blob.size) + ")." +
          (withFiles && r.filesSkipped ? " Files were left out because they are over 60 MB in total." : "") +
          (withFiles && !r.filesSkipped ? " Included " + r.fileCount + " uploaded files." : "")
      );
    } catch {
      setError("Could not build the backup. Try again without files.");
    }
    setBusy(false);
  }

  async function pick(f: File | null) {
    if (!f) return;
    setError("");
    setMsg("");
    setConfirm(false);
    const res = parseBackup(await f.text());
    if (!res.ok) {
      setLoaded(null);
      setError(res.error);
      return;
    }
    setLoaded(res.backup);
    setLoadedName(f.name);
  }

  async function restore() {
    if (!loaded) return;
    setBusy(true);
    setConfirm(false);
    const n = restoreData(loaded);
    const files = await restoreFiles(loaded);
    setMsg("Restored " + n + " saved items and " + files + " files. Reloading...");
    setTimeout(() => window.location.reload(), 1200);
  }

  const summary = loaded ? summarize(loaded) : [];

  return (
    <>
      <div className="berry-top">
        <MiniStat label="Saved items in this browser" value={String(info.keys)} icon="database" variant="plain" tone="light" />
        <MiniStat label="Approx. size" value={formatSize(info.bytes)} icon="clock" variant="plain" tone="dark" />
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>Download a backup</h3></div>
        <p className="muted notice">
          Saves shops, ads, download list, media list, content, themes, components, data sets, features, releases and admin users in one JSON file.
          Login, Integrations and credentials are never included.
        </p>
        <label className="check-row" style={{ display: "flex", gap: 8, alignItems: "center", margin: "10px 0" }}>
          <input type="checkbox" checked={withFiles} onChange={(ev) => setWithFiles(ev.target.checked)} />
          Also include uploaded files (downloads and media, up to 60 MB in total)
        </label>
        <div className="pub-actions">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={make}>
            <Icon name="download" size={18} /> {busy ? "Working..." : "Download backup"}
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h3>Restore from a backup</h3></div>
        <label className="dropzone">
          <Icon name="upload" size={26} />
          <strong>{loaded ? loadedName : "Choose a backup .json file"}</strong>
          <span className="muted">Restoring replaces the saved items that are in the file. Others stay as they are.</span>
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(ev) => {
              void pick(ev.target.files?.[0] ?? null);
              ev.target.value = "";
            }}
          />
        </label>
        {loaded ? (
          <>
            <p className="muted notice">
              Backup made on {loaded.created ? new Date(loaded.created).toLocaleString("en-GB") : "an unknown date"}
              {loaded.files ? ", with uploaded files" : ", without uploaded files"}.
            </p>
            <ul className="activity">
              {summary.map((s) => (
                <li key={s.label}>
                  <div className="act-body"><strong>{s.label}</strong></div>
                  <span className="badge badge-published">{s.count}</span>
                </li>
              ))}
              <li>
                <div className="act-body"><strong>All saved items</strong></div>
                <span className="badge badge-muted">{Object.keys(loaded.data).length}</span>
              </li>
            </ul>
            <div className="pub-actions" style={{ marginTop: 14 }}>
              {confirm ? (
                <>
                  <button type="button" className="btn btn-danger" disabled={busy} onClick={restore}>Yes, restore now</button>
                  <button type="button" className="btn" autoFocus onClick={() => setConfirm(false)}>Cancel</button>
                </>
              ) : (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setConfirm(true)}>
                  <Icon name="check" size={18} /> Restore this backup
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>

      {error ? <p role="alert" className="form-error" style={{ marginTop: 12 }}>{error}</p> : null}
      {msg ? <p role="status" className="muted notice" style={{ marginTop: 12 }}>{msg}</p> : null}
    </>
  );
}
'@
Add-NewFile "src\components\BackupRestore.tsx" $nf1
$nf2 = @'
import PageHeader from "@/components/PageHeader";
import BackupRestore from "@/components/BackupRestore";

export default function BackupPage() {
  return (
    <>
      <PageHeader title="Backup & Restore" desc="Save everything from this admin to a file, or bring it back from one." />
      <BackupRestore />
    </>
  );
}
'@
Add-NewFile "src\app\(dashboard)\backup\page.tsx" $nf2
$p0_0o = @'
      { href: "/integrations"
'@
$p0_0n = @'
      { href: "/backup", label: "Backup & Restore", desc: "Save everything from this admin to a file, or bring it back from one.", icon: "database" },
      { href: "/integrations"
'@
Add-Patch "src\lib\nav.ts" 'href: "/backup"' @(
  ,@($p0_0o, $p0_0n)
)
$p1_0o = @'
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations"];
'@
$p1_0n = @'
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations", "/backup"];
'@
Add-Patch "src\lib\permissions.ts" '"/backup"' @(
  ,@($p1_0o, $p1_0n)
)

if ($problems.Count -gt 0) {
  Write-Host "STOPPED. No file was changed." -ForegroundColor Red
  $problems | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
  exit 1
}

foreach ($rel in $plan.Keys) {
  $full = Join-Path $root $rel
  $copy = Join-Path $backup ($rel -replace '^\.\.\\saleproof-client', '__client')
  [void][System.IO.Directory]::CreateDirectory((Split-Path -Parent $copy))
  Copy-Item -LiteralPath $full -Destination $copy -Force
  [System.IO.File]::WriteAllText($full, $plan[$rel], $utf8)
  Write-Host "  [OK] $rel" -ForegroundColor Green
}
foreach ($rel in $newFiles.Keys) {
  $full = Join-Path $root $rel
  [void][System.IO.Directory]::CreateDirectory((Split-Path -Parent $full))
  [System.IO.File]::WriteAllText($full, $newFiles[$rel], $utf8)
  Write-Host "  [NEW] $rel" -ForegroundColor Green
}

Write-Host "TypeScript check (admin)..." -ForegroundColor Yellow
cmd /c "npx tsc --noEmit 2>&1"
if ($LASTEXITCODE -eq 0) { Write-Host "Admin: no TypeScript errors." -ForegroundColor Green }
else { Write-Host "Admin TypeScript errors above. Send me the output." -ForegroundColor Red }

$client = Join-Path $root "..\saleproof-client"
if (Test-Path -LiteralPath (Join-Path $client "node_modules")) {
  Write-Host "TypeScript check (client)..." -ForegroundColor Yellow
  Push-Location $client
  cmd /c "npx tsc --noEmit 2>&1"
  if ($LASTEXITCODE -eq 0) { Write-Host "Client: no TypeScript errors." -ForegroundColor Green }
  else { Write-Host "Client TypeScript errors above. Send me the output." -ForegroundColor Red }
  Pop-Location
}
if ($plan.Count -gt 0) { Write-Host "Backup: $backup" -ForegroundColor DarkGray }
Write-Host ""
Write-Host "Next: open http://localhost:3001/backup (Owner only), download a backup, then try Restore." -ForegroundColor Cyan