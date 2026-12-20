# change29.ps1 - Page Access on the backend (api mode), no page flashes open while rules load.
# Replaces the broken change.patch. Run from the Code2 folder:  .\change29.ps1
# Safety: checks every edit in memory first, backs up the 5 existing files, then writes. Nothing is written if a check fails.

$ErrorActionPreference = "Stop"

$root = (Get-Location).Path
$admin = Join-Path $root "Frontend\saleproof-admin"
if (-not (Test-Path (Join-Path $admin "package.json"))) { throw "Run this from the Code2 folder (Frontend\saleproof-admin not found)." }

# A failed git am leaves a half-applied state behind. Clear it.
if (Test-Path (Join-Path $root ".git\rebase-apply")) {
  Write-Host "Cancelling the unfinished git am..."
  $ErrorActionPreference = "Continue"
  git -C $root am --abort
  $ErrorActionPreference = "Stop"
}

$utf8 = New-Object System.Text.UTF8Encoding($false)

function Norm([string]$s) { return ($s -replace "`r", "") }

function Read-File([string]$rel) {
  $p = Join-Path $admin $rel
  if (-not (Test-Path $p)) { throw "Missing file: $rel" }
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

# ---------- New content ----------

$accessTs = @'
// Pure rules for "Page access". No imports, so they can be unit tested with `node --test`.

export type Perms = Partial<Record<"Editor" | "Viewer", string[]>>;
export type Restricted = "Editor" | "Viewer";

const PAGE = /^\/[a-z0-9/-]{0,60}$/;

// Accepts whatever came from the server or from storage and keeps only what is safe to use:
// the Editor and Viewer lists, each a list of page paths (max 60, no duplicates).
export function cleanPerms(value: unknown): Perms {
  const out: Perms = {};
  if (!value || typeof value !== "object") return out;
  for (const role of ["Editor", "Viewer"] as const) {
    const list = (value as Record<string, unknown>)[role];
    if (!Array.isArray(list)) continue;
    out[role] = [...new Set(list.filter((p): p is string => typeof p === "string" && PAGE.test(p)))].slice(0, 60);
  }
  return out;
}

// True when this role may not open the page (the page or a page under it is on the role's blocked list).
export function isBlocked(perms: Perms, role: string, pathname: string): boolean {
  if (role !== "Editor" && role !== "Viewer") return false;
  return (perms[role] ?? []).some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Ticks or unticks one page for one role. Returns a new object, the old one is not changed.
export function togglePage(perms: Perms, role: Restricted, href: string): Perms {
  const cur = perms[role] ?? [];
  return { ...perms, [role]: cur.includes(href) ? cur.filter((x) => x !== href) : [...cur, href] };
}
'@

$accessTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPerms, isBlocked, togglePage } from "../src/lib/access.ts";

test("cleanPerms keeps only Editor / Viewer lists of safe page paths", () => {
  assert.deepEqual(cleanPerms(null), {});
  assert.deepEqual(cleanPerms("x"), {});
  assert.deepEqual(cleanPerms({ Owner: ["/backup"], Editor: ["/media-library", "/media-library", "backup", "/A", 5, "/ok-page"] }), { Editor: ["/media-library", "/ok-page"] });
  assert.deepEqual(cleanPerms({ Viewer: "nope" }), {});
  assert.equal(cleanPerms({ Viewer: Array.from({ length: 100 }, (_, i) => "/p" + i) }).Viewer.length, 60);
});

test("isBlocked matches the page and the pages under it, for Editor and Viewer only", () => {
  const perms = { Viewer: ["/media-library"], Editor: ["/ads-manager"] };
  assert.equal(isBlocked(perms, "Viewer", "/media-library"), true);
  assert.equal(isBlocked(perms, "Viewer", "/media-library/new"), true);
  assert.equal(isBlocked(perms, "Viewer", "/media-library-2"), false);
  assert.equal(isBlocked(perms, "Editor", "/media-library"), false);
  assert.equal(isBlocked(perms, "Owner", "/media-library"), false);
  assert.equal(isBlocked({}, "Viewer", "/anything"), false);
});

test("togglePage adds and removes a page without changing the old object", () => {
  const a = { Viewer: ["/a"] };
  const b = togglePage(a, "Viewer", "/b");
  assert.deepEqual(b.Viewer, ["/a", "/b"]);
  assert.deepEqual(a.Viewer, ["/a"]);
  assert.deepEqual(togglePage(b, "Viewer", "/a").Viewer, ["/b"]);
  assert.deepEqual(togglePage({}, "Editor", "/x"), { Editor: ["/x"] });
});
'@

$permissionsTs = @'
"use client";

import { useEffect, useState } from "react";
import { cleanPerms, isBlocked, type Perms } from "@/lib/access";
import { AUTH_MODE } from "@/lib/auth";
import { SESSION_EVENT, getSession } from "@/lib/session";

export type { Perms };

export type AppRole = "Owner" | "Editor" | "Viewer";

// Pages that only an Owner can open (System group). Add or remove paths here.
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations", "/backup", "/terminal"];

// Pages an Editor or Viewer is not allowed to open (set in Admin Users > Page access). Owners can always open everything.
export const PERMS_KEY = "sp-admin-permissions";
export const PERMS_EVENT = "sp-admin-perms-updated";

// With the backend (api mode) the rules come from GET /admin/permissions and live in this variable.
// null = not loaded yet. In demo mode the rules are in this browser (localStorage).
let remote: Perms | null = null;

export function setRemotePerms(p: unknown): void {
  remote = cleanPerms(p);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PERMS_EVENT));
}

// Loaded (or demo mode, where there is nothing to wait for).
export function permsReady(): boolean {
  return AUTH_MODE !== "api" || remote !== null;
}

export function loadPerms(): Perms {
  if (AUTH_MODE === "api") return remote ?? {};
  try {
    const raw = localStorage.getItem(PERMS_KEY);
    if (raw) return cleanPerms(JSON.parse(raw));
  } catch {
    /* nothing saved: everything is open */
  }
  return {};
}

export function savePerms(p: Perms): boolean {
  try {
    localStorage.setItem(PERMS_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

// Anything we do not recognise becomes Viewer (least access).
export function normalizeRole(role: string | null | undefined): AppRole {
  const r = (role ?? "").trim().toLowerCase();
  if (r === "owner" || r === "admin" || r === "superadmin" || r === "super admin") return "Owner";
  if (r === "editor") return "Editor";
  return "Viewer";
}

export function canOpen(role: AppRole, pathname: string): boolean {
  const restricted = OWNER_ONLY.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (restricted) return role === "Owner";
  if (role === "Owner" || pathname === "/") return true;
  // Until the rules arrive from the server, an Editor or Viewer sees only the Overview. No page flashes open.
  if (!permsReady()) return false;
  return !isBlocked(loadPerms(), role, pathname);
}

export function canEdit(role: AppRole): boolean {
  return role !== "Viewer";
}

export function useRole(): AppRole {
  const [role, setRole] = useState<AppRole>(() => normalizeRole(getSession()?.role));
  // The role itself may not change when the page rules do, so a counter makes React draw the screen again.
  const [, setTick] = useState(0);
  useEffect(() => {
    const read = () => setRole(normalizeRole(getSession()?.role));
    const rules = () => setTick((n) => n + 1);
    read();
    // The server may correct the role after sign-in (see AuthGuard).
    window.addEventListener(SESSION_EVENT, read);
    // Every screen that calls canOpen() also calls useRole(), so this one event refreshes them all
    // when the page rules arrive or an Owner changes them.
    window.addEventListener(PERMS_EVENT, rules);
    return () => {
      window.removeEventListener(SESSION_EVENT, read);
      window.removeEventListener(PERMS_EVENT, rules);
    };
  }, []);
  return role;
}
'@

$pageAccessTsx = @'
"use client";

import { useEffect, useState } from "react";
import { togglePage } from "@/lib/access";
import { AUTH_MODE } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { OWNER_ONLY, loadPerms, savePerms, setRemotePerms, type Perms } from "@/lib/permissions";
import { keys, useApiMutation, useApiQuery } from "@/lib/queries";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { errorText } from "@/lib/usersApi";

type Saved = { permissions: Perms };

// Demo mode keeps the rules in this browser. In api mode they are read from and saved to /admin/permissions.
export default function PageAccess() {
  const live = AUTH_MODE === "api";
  const [local, setLocal] = useState<Perms>({});
  const [msg, setMsg] = useState("");
  useAutoDismiss(msg, setMsg);

  const server = useApiQuery<Saved>(keys.permissions, "/admin/permissions", { enabled: live, staleTime: 30_000 });
  const save = useApiMutation<Saved, Perms>("PUT", "/admin/permissions", { invalidate: [keys.permissions] });

  useEffect(() => {
    if (!live) setLocal(loadPerms());
  }, [live]);

  const perms: Perms = live ? (server.data?.permissions ?? {}) : local;
  const waiting = live && server.isPending;

  async function toggle(r: "Editor" | "Viewer", href: string) {
    const next = togglePage(perms, r, href);
    if (!live) {
      setLocal(next);
      setMsg(savePerms(next) ? "Page access saved." : "Saved for this session only (storage blocked or full).");
      return;
    }
    try {
      const res = await save.mutateAsync(next);
      setRemotePerms(res.permissions);
      setMsg("Page access saved.");
    } catch (err) {
      setMsg(errorText(err));
    }
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-head"><h3>Page access</h3></div>
      <p className="muted notice">
        Choose which pages Editors and Viewers can open. Owners can open everything. Admin Users, Backup and Integrations are always Owner only.
      </p>
      {msg ? <p role="status" className="muted notice">{msg}</p> : null}
      {server.isError ? (
        <p role="alert" className="form-error">
          {errorText(server.error, "Could not load page access.")}{" "}
          <button type="button" className="btn" onClick={() => server.refetch()}>Try again</button>
        </p>
      ) : null}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Page</th>
              <th>Editor</th>
              <th>Viewer</th>
            </tr>
          </thead>
          <tbody>
            {NAV.filter((n) => n.href !== "/" && !OWNER_ONLY.includes(n.href)).map((n) => (
              <tr key={n.href}>
                <td><strong>{n.label}</strong></td>
                {(["Editor", "Viewer"] as const).map((r) => (
                  <td key={r}>
                    <input
                      type="checkbox"
                      aria-label={n.label + " for " + r}
                      checked={!(perms[r] ?? []).includes(n.href)}
                      disabled={waiting || save.isPending || server.isError}
                      onChange={() => toggle(r, n.href)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
'@

# ---------- Plan every edit in memory first ----------

$gate = Read-File "src\components\AccessGate.tsx"
$guard = Read-File "src\components\AuthGuard.tsx"
$pa = Read-File "src\components\PageAccess.tsx"
$perm = Read-File "src\lib\permissions.ts"
$accessPath = Join-Path $admin "src\lib\access.ts"
$testPath = Join-Path $admin "tests\access.test.mjs"

$gateNew = $gate.Text
if ($gateNew -notmatch "permsReady") {
  $gateNew = Swap $gateNew 'import { canOpen, useRole } from "@/lib/permissions";' 'import { canOpen, permsReady, useRole } from "@/lib/permissions";' "AccessGate import"
  $gateNew = Swap $gateNew "  if (!canOpen(role, pathname)) {" @'
  // An Editor or Viewer waits for the page rules, so a blocked page never flashes open.
  if (role !== "Owner" && pathname !== "/" && !permsReady()) return null;

  if (!canOpen(role, pathname)) {
'@ "AccessGate check"
}

$guardNew = $guard.Text
if ($guardNew -notmatch "setRemotePerms") {
  $guardImport = 'import { keys } from "@/lib/queries";' + "`n" + 'import { setRemotePerms } from "@/lib/permissions";'
  $guardNew = Swap $guardNew 'import { keys } from "@/lib/queries";' $guardImport "AuthGuard import"
  $guardNew = Swap $guardNew @'
  useEffect(() => {
    // Signed out in another tab: leave this one too.
'@ @'
  // Which pages Editors and Viewers may not open. Re-read when the tab is focused again, so an Owner's change
  // reaches everyone without a sign-in. If it cannot be read the pages stay open (this is a menu rule; the data
  // is protected by the backend).
  const rules = useQuery({
    queryKey: keys.permissions,
    queryFn: ({ signal }) => api<{ permissions: unknown }>("/admin/permissions", { signal }),
    enabled: ok && AUTH_MODE === "api",
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (rules.data) setRemotePerms(rules.data.permissions);
    else if (rules.isError) setRemotePerms({});
  }, [rules.data, rules.isError]);

  useEffect(() => {
    // Signed out in another tab: leave this one too.
'@ "AuthGuard rules block"
}

# ---------- Backup, then write ----------

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$bak = Join-Path $admin ("_backup\change29-" + $stamp)
foreach ($f in @($gate, $guard, $pa, $perm)) {
  $dest = Join-Path $bak $f.Rel
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Copy-Item $f.Path $dest
}
Write-Host "Backup: $bak"

function Write-Out($file, [string]$text) {
  $out = $text
  if ($file.Crlf) { $out = $text -replace "`n", "`r`n" }
  [IO.File]::WriteAllText($file.Path, $out, $utf8)
}
function Write-New([string]$path, [string]$text) {
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  [IO.File]::WriteAllText($path, ((Norm $text) -replace "`n", "`r`n"), $utf8)
}

Write-Out $gate $gateNew
Write-Out $guard $guardNew
Write-Out $pa (Norm $pageAccessTsx)
Write-Out $perm (Norm $permissionsTs)
Write-New $accessPath $accessTs
Write-New $testPath $accessTest

# npm writes warnings to stderr; do not let that stop the checks.
$ErrorActionPreference = "Continue"
Write-Host "Written: AccessGate, AuthGuard, PageAccess, permissions, access.ts, access.test.mjs"

# ---------- Check ----------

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
Write-Host "Done. To undo, copy the files from $bak back to Frontend\saleproof-admin and delete src\lib\access.ts and tests\access.test.mjs."