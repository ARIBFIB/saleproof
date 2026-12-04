# change21.ps1 - Safety fixes (audit items C2, M4, M5, H5)
#
# What this does:
#   1. EDIT src\lib\auth.ts                    demo sign-in (no password check) is refused in a PRODUCTION build
#                                              unless NEXT_PUBLIC_ALLOW_DEMO=1 is set      (audit C2)
#   2. EDIT src\app\login\page.tsx             hides the "demo mode" hint when demo sign-in is refused
#   3. EDIT src\components\Integrations.tsx    uses normalizeRole() like the rest of the app   (audit M5)
#   4. EDIT src\components\AccessGate.tsx      Viewer: a button starting with "Clear" is no longer treated as
#                                              safe (only "Clear search / Clear filter(s)")     (audit M4)
#   5. EDIT src\lib\backup.ts                  restoring a backup no longer overwrites Admin Users or
#                                              Page access (permissions); the summary no longer lists them (audit H5)
#   6. EDIT .env.example                       documents NEXT_PUBLIC_ALLOW_DEMO
#
# Nothing else is touched. Run from the saleproof-admin folder:   .\change21.ps1
# Safe to run twice. If any expected text is not found, NOTHING is changed.
# Originals are copied to _backup\change21-<time>\ so you can copy them back.

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) {
    Write-Host "Run this from the saleproof-admin folder (src folder not found)." -ForegroundColor Red
    exit 1
}
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-File([string]$rel) {
    $p = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $p)) { throw "Missing file: $rel" }
    $raw = [System.IO.File]::ReadAllText($p)
    $t = ($raw -replace "`r+`n", "`n") -replace "`r", "`n"
    [pscustomobject]@{ Rel = $rel; Path = $p; Text = $t; Crlf = ($raw -match "`r`n") }
}

function Norm([string]$s) {
    return (($s -replace "`r+`n", "`n") -replace "`r", "`n").TrimEnd("`n")
}

function Count-Of([string]$text, [string]$needle) {
    return ($text.Split(@($needle), [System.StringSplitOptions]::None)).Count - 1
}

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
    $o = Norm $old
    $n = Norm $new
    $c = Count-Of $text $o
    if ($c -ne 1) { throw "Cannot patch ($label): expected 1 match, found $c. Nothing was changed." }
    return $text.Replace($o, $n)
}

$plan = New-Object System.Collections.ArrayList
function Add-Plan([string]$rel, [string]$text, [bool]$crlf) {
    [void]$plan.Add([pscustomobject]@{ Rel = $rel; Text = $text; Crlf = $crlf })
}

# ---------------------------------------------------------------- 1. src\lib\auth.ts
$f = Read-File 'src\lib\auth.ts'
if ($f.Text.Contains('DEMO_BLOCKED')) {
    Write-Host "src\lib\auth.ts: already updated, skipping."
} else {
    $t = $f.Text

    $old = @'
export const AUTH_MODE: "demo" | "api" = process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? "api" : "demo";
'@
    $new = @'
export const AUTH_MODE: "demo" | "api" = process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? "api" : "demo";

// Demo sign-in does NOT check passwords. In a production build it is refused,
// unless you deliberately set NEXT_PUBLIC_ALLOW_DEMO=1 (for example to test "npm run start" on your own PC).
export const DEMO_BLOCKED: boolean =
  AUTH_MODE === "demo" && process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_DEMO !== "1";
'@
    $t = Replace-Once $t $old $new 'auth.ts: DEMO_BLOCKED constant'

    $old = @'
  const u = loadUsers().find((x) => x.email.toLowerCase() === e);
'@
    $new = @'
  if (DEMO_BLOCKED) {
    return { ok: false, error: "Demo sign-in is turned off in production. Set NEXT_PUBLIC_AUTH_MODE=api and connect the backend." };
  }

  const u = loadUsers().find((x) => x.email.toLowerCase() === e);
'@
    $t = Replace-Once $t $old $new 'auth.ts: demo guard in login()'
    Add-Plan 'src\lib\auth.ts' $t $f.Crlf
}

# ---------------------------------------------------------------- 2. src\app\login\page.tsx
$f = Read-File 'src\app\login\page.tsx'
if ($f.Text.Contains('DEMO_BLOCKED')) {
    Write-Host "src\app\login\page.tsx: already updated, skipping."
} else {
    $t = $f.Text

    $old = @'
import { AUTH_MODE, login, secondsLeft } from "@/lib/auth";
'@
    $new = @'
import { AUTH_MODE, DEMO_BLOCKED, login, secondsLeft } from "@/lib/auth";
'@
    $t = Replace-Once $t $old $new 'login page: import'

    $old = @'
        {AUTH_MODE === "demo" ? (
'@
    $new = @'
        {AUTH_MODE === "demo" && !DEMO_BLOCKED ? (
'@
    $t = Replace-Once $t $old $new 'login page: demo note'
    Add-Plan 'src\app\login\page.tsx' $t $f.Crlf
}

# ---------------------------------------------------------------- 3. src\components\Integrations.tsx
$f = Read-File 'src\components\Integrations.tsx'
if ($f.Text.Contains('normalizeRole')) {
    Write-Host "src\components\Integrations.tsx: already updated, skipping."
} else {
    $t = $f.Text

    $old = @'
import { getSession } from "@/lib/session";
'@
    $new = @'
import { normalizeRole } from "@/lib/permissions";
import { getSession } from "@/lib/session";
'@
    $t = Replace-Once $t $old $new 'Integrations: import'

    $old = @'
    setCanEdit(getSession()?.role === "Owner");
'@
    $new = @'
    setCanEdit(normalizeRole(getSession()?.role) === "Owner");
'@
    $t = Replace-Once $t $old $new 'Integrations: canEdit'
    Add-Plan 'src\components\Integrations.tsx' $t $f.Crlf
}

# ---------------------------------------------------------------- 4. src\components\AccessGate.tsx
$f = Read-File 'src\components\AccessGate.tsx'
if ($f.Text.Contains('clear (search')) {
    Write-Host "src\components\AccessGate.tsx: already updated, skipping."
} else {
    $old = @'
const SAFE_WORDS = /^(close|cancel|next|prev|previous|back|preview|view|show|hide|filter|sort|page|export|download|copy|search|clear)/i;
'@
    $new = @'
const SAFE_WORDS = /^(close|cancel|next|prev|previous|back|preview|view|show|hide|filter|sort|page|export|download|copy|search|clear (search|filters?))/i;
'@
    $t = Replace-Once $f.Text $old $new 'AccessGate: SAFE_WORDS'
    Add-Plan 'src\components\AccessGate.tsx' $t $f.Crlf
}

# ---------------------------------------------------------------- 5. src\lib\backup.ts
$f = Read-File 'src\lib\backup.ts'
if ($f.Text.Contains('PROTECTED_ON_RESTORE')) {
    Write-Host "src\lib\backup.ts: already updated, skipping."
} else {
    $t = $f.Text

    $old = @'
  { key: "sp-admin-users", label: "Admin users" },
'@
    $t = Replace-Once $t $old '' 'backup: summary list'

    $old = @'
// Writes every saved key from the backup (keys that are not in the backup stay as they are).
export function restoreData(b: BackupFile): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    try {
'@
    $new = @'
// These two are never overwritten by a restore: a backup file could otherwise add Owner accounts
// or change who can open which page. Manage them in Admin Users.
const PROTECTED_ON_RESTORE = ["sp-admin-users", "sp-admin-permissions"];

// Writes every saved key from the backup (keys that are not in the backup stay as they are).
export function restoreData(b: BackupFile): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    if (PROTECTED_ON_RESTORE.includes(k)) continue;
    try {
'@
    $t = Replace-Once $t $old $new 'backup: restoreData'
    Add-Plan 'src\lib\backup.ts' $t $f.Crlf
}

# ---------------------------------------------------------------- 6. .env.example (optional documentation)
$envPath = Join-Path $root '.env.example'
if (Test-Path -LiteralPath $envPath) {
    $f = Read-File '.env.example'
    if ($f.Text.Contains('NEXT_PUBLIC_ALLOW_DEMO')) {
        Write-Host ".env.example: already updated, skipping."
    } else {
        $add = "# Demo sign-in has no real password check, so a production build refuses it. Set to 1 only to test locally with npm run start.`n# NEXT_PUBLIC_ALLOW_DEMO=1"
        $t = $f.Text.TrimEnd("`n") + "`n" + $add + "`n"
        Add-Plan '.env.example' $t $f.Crlf
    }
}

if ($plan.Count -eq 0) {
    Write-Host "Change 21 is already applied. Nothing to do." -ForegroundColor Green
    exit 0
}

# ---------------------------------------------------------------- phase 2: backup, then write
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $root ('_backup\change21-' + $stamp)

foreach ($p in $plan) {
    $target = Join-Path $root $p.Rel
    if (Test-Path -LiteralPath $target) {
        $dest = Join-Path $backupRoot $p.Rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $target -Destination $dest -Force
    } else {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    }
    $out = $p.Text
    if ($p.Crlf) { $out = $out -replace "`n", "`r`n" }
    [System.IO.File]::WriteAllText($target, $out, $utf8)
    Write-Host ("  written: " + $p.Rel)
}

Write-Host ""
Write-Host "Change 21 applied: safety fixes." -ForegroundColor Green
Write-Host ("Backup of the old files: _backup\change21-" + $stamp)
Write-Host ""
Write-Host "Next:"
Write-Host "  1. npm run typecheck      (should pass with no errors)"
Write-Host "  2. npm run dev            sign in as before: nothing changes in development"
Write-Host "  3. Sign in as a Viewer: a button named 'Clear ...' (other than search/filter) is now disabled"
Write-Host "  4. Backup page: restore a backup; Admin Users and Page access stay as they were"
Write-Host "  5. npm run build then npm run start: demo sign-in is refused. To test it locally anyway, put"
Write-Host "     NEXT_PUBLIC_ALLOW_DEMO=1 in .env.local and build again. Never set it on a real server."