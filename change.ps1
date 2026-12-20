# change3.ps1  -  Module: Admin color theme, more contrast (light and dark)
# What it does:
#  - adds a "Contrast pass" block at the end of globals.css: darker text and muted text in light mode, lighter in dark mode,
#    clearer card and input borders, readable status colors (Published / Draft / In review / errors / deltas),
#    clearer switches, and a darker blue stat card
#  - makes Ant Design pieces (Modal, Table) use the same colors in AntdProvider.tsx
#  - adds tests\contrast.test.mjs, which checks the WCAG contrast ratios so a later edit cannot make text hard to read
# Works in demo and api mode. The theme button (light / dark) keeps working.
# To undo: put back the files from Frontend\saleproof-admin\.backup\change3 (or remove the "Contrast pass" block).
#
# Run from Code2 (or from anywhere):   .\change3.ps1
# Options:  -Repo "D:\path\to\saleproof"   -SkipChecks (skip typecheck and tests)
# Safe to run twice.

param(
  [string]$Repo = "",
  [switch]$SkipChecks
)

$ErrorActionPreference = "Stop"

# ---- find the admin folder ----
$here = (Get-Location).Path
$candidates = @($Repo, (Join-Path $here "saleproof"), $here, (Join-Path $PSScriptRoot "saleproof"), $PSScriptRoot) | Where-Object { $_ }
$Admin = $null
foreach ($c in $candidates) {
  $p = Join-Path $c "Frontend\saleproof-admin"
  if (Test-Path (Join-Path $p "package.json")) { $Admin = $p; break }
}
if (-not $Admin) { throw "Could not find Frontend\saleproof-admin. Run this from Code2, or pass -Repo ""D:\path\to\saleproof""." }
Write-Host "Admin folder: $Admin" -ForegroundColor Cyan

$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $Admin ".backup\change3"
New-Item -ItemType Directory -Force -Path $backup | Out-Null

function Backup-File([string]$Path, [string]$Name) {
  Copy-Item -LiteralPath $Path -Destination (Join-Path $backup ($Name + ".bak")) -Force
}

# ---- the CSS block ----
$css = @'
/* ---------- Contrast pass (change3) ---------- */
/* Stronger text, borders and status colors in light and dark. Same selectors as the Theme block above, so this one wins by order. */
:root {
  --bg: #e6ecf3; --surface: #ffffff; --border: #c3ccd9;
  --text: #0b1220; --text-2: #1f2a3b; --muted: #4a5568;
  --primary: #1565c0; --primary-light: #d6e8fb;
  --secondary: #5e35b1; --secondary-dark: #4527a0; --secondary-light: #e4d9f5;
  --on-secondary: #ffffff;
  --ok: #136c3a; --ok-rgb: 22, 163, 74;
  --warn: #7a4f00; --warn-rgb: 245, 158, 11;
  --info: #0d57a6; --info-rgb: 30, 136, 229;
  --danger: #b3261e; --tint: .16;
  --switch-off: #667085; --switch-on: #1565c0;
  --shadow: 0 2px 14px rgba(15, 23, 42, 0.12);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0a1129; --surface: #172041; --border: #3b4a78;
    --text: #f4f7fc; --text-2: #d8dfed; --muted: #a9b4cf;
    --primary: #90caf9; --primary-light: #1b2b57;
    --secondary: #b39ddb; --secondary-dark: #d4c8ee; --secondary-light: #2e2962;
    --on-secondary: #0a1129;
    --ok: #6fe3a1; --ok-rgb: 34, 197, 94;
    --warn: #ffd166; --warn-rgb: 245, 158, 11;
    --info: #90caf9; --info-rgb: 66, 165, 245;
    --danger: #ff8a80; --tint: .20;
    --switch-off: #5b6a93; --switch-on: #1976d2;
    --shadow: 0 2px 14px rgba(0, 0, 0, 0.5);
  }
}
:root[data-theme="light"] {
  color-scheme: light;
  --bg: #e6ecf3; --surface: #ffffff; --border: #c3ccd9;
  --text: #0b1220; --text-2: #1f2a3b; --muted: #4a5568;
  --primary: #1565c0; --primary-light: #d6e8fb;
  --secondary: #5e35b1; --secondary-dark: #4527a0; --secondary-light: #e4d9f5;
  --on-secondary: #ffffff;
  --ok: #136c3a; --ok-rgb: 22, 163, 74;
  --warn: #7a4f00; --warn-rgb: 245, 158, 11;
  --info: #0d57a6; --info-rgb: 30, 136, 229;
  --danger: #b3261e; --tint: .16;
  --switch-off: #667085; --switch-on: #1565c0;
  --shadow: 0 2px 14px rgba(15, 23, 42, 0.12);
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #0a1129; --surface: #172041; --border: #3b4a78;
  --text: #f4f7fc; --text-2: #d8dfed; --muted: #a9b4cf;
  --primary: #90caf9; --primary-light: #1b2b57;
  --secondary: #b39ddb; --secondary-dark: #d4c8ee; --secondary-light: #2e2962;
  --on-secondary: #0a1129;
  --ok: #6fe3a1; --ok-rgb: 34, 197, 94;
  --warn: #ffd166; --warn-rgb: 245, 158, 11;
  --info: #90caf9; --info-rgb: 66, 165, 245;
  --danger: #ff8a80; --tint: .20;
  --switch-off: #5b6a93; --switch-on: #1976d2;
  --shadow: 0 2px 14px rgba(0, 0, 0, 0.5);
}

.badge-published { background: rgba(var(--ok-rgb), var(--tint)); color: var(--ok); }
.badge-draft { background: rgba(var(--warn-rgb), var(--tint)); color: var(--warn); }
.badge-review { background: rgba(var(--info-rgb), var(--tint)); color: var(--info); }
.stat-delta { background: rgba(var(--ok-rgb), var(--tint)); color: var(--ok); }
.mini-delta { color: var(--ok); }
.pop-change.up { color: var(--ok); }
.pop-change.down { color: var(--danger); }
.form-error { color: var(--danger); }
.btn-danger { color: var(--danger); border-color: var(--danger); }
.btn-danger:hover { color: var(--danger); border-color: var(--danger); }
.icon-btn-warn { background: rgba(var(--warn-rgb), var(--tint)); color: var(--warn); }
.icon-btn-warn:hover { background: #ffc107; color: #1a1a1a; }
.stat-blue { background: linear-gradient(135deg, #1565c0, #1e88e5); }
.switch { background: var(--switch-off); }
.switch.on { background: var(--switch-on); }
.profile-btn .avatar { background: var(--secondary); color: var(--on-secondary); }
'@

# ---- the contrast test ----
$testText = @'
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Reads the "Contrast pass" block of globals.css and checks WCAG contrast of the colors it defines,
// so a later edit that makes text or status colors hard to read fails here.
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8").replace(/\r/g, "");
const start = css.indexOf("/* ---------- Contrast pass");
assert.ok(start >= 0, "Contrast pass block is missing from globals.css");
const pass = css.slice(start);

function tokens(selector) {
  const i = pass.indexOf(selector + " {");
  assert.ok(i >= 0, "missing " + selector);
  const body = pass.slice(i, pass.indexOf("}", i));
  const out = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function lum(h) {
  const [r, g, b] = rgb(h).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function mix(fgList, bg, alpha) {
  const f = fgList.split(",").map((n) => Number(n.trim()));
  const b = rgb(bg);
  return "#" + f.map((c, i) => Math.round(c * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
}

for (const [name, selector] of [["light", ':root[data-theme="light"]'], ["dark", ':root[data-theme="dark"]']]) {
  const t = tokens(selector);

  test(name + ": body text is easy to read on cards and on the page", () => {
    for (const k of ["text", "text-2"]) {
      assert.ok(ratio(t[k], t.surface) >= 7, k + " on surface");
      assert.ok(ratio(t[k], t.bg) >= 7, k + " on page");
    }
  });

  test(name + ": muted text passes AA on cards and on the page", () => {
    assert.ok(ratio(t.muted, t.surface) >= 4.5, "muted on surface");
    assert.ok(ratio(t.muted, t.bg) >= 4.5, "muted on page");
  });

  test(name + ": card borders are visible, but not harsh", () => {
    const r = ratio(t.border, t.surface);
    assert.ok(r >= 1.5 && r <= 3, "border vs surface is " + r.toFixed(2));
  });

  test(name + ": status colors pass AA on their tinted badge", () => {
    for (const s of ["ok", "warn", "info"]) {
      assert.ok(ratio(t[s], mix(t[s + "-rgb"], t.surface, Number(t.tint))) >= 4.5, s + " badge on surface");
    }
    assert.ok(ratio(t.danger, t.surface) >= 4.5, "danger on surface");
  });

  test(name + ": accent colors are readable", () => {
    assert.ok(ratio(t["on-secondary"], t.secondary) >= 4.5, "button text on secondary");
    assert.ok(ratio(t["secondary-dark"], t["secondary-light"]) >= 4.5, "active nav text");
    assert.ok(ratio(t.primary, t["primary-light"]) >= 4.5, "primary on its light tint");
    assert.ok(ratio("#ffffff", t["switch-on"]) >= 4.5, "switch knob on");
    assert.ok(ratio("#ffffff", t["switch-off"]) >= 4.5, "switch knob off");
  });
}
'@

# ---- 1) globals.css: add the Contrast pass block at the end ----
$cssPath = Join-Path $Admin "src\app\globals.css"
if (-not (Test-Path -LiteralPath $cssPath)) { throw "Missing src\app\globals.css" }
$cur = [System.IO.File]::ReadAllText($cssPath)
if ($cur.Contains("Contrast pass (change3)")) {
  Write-Host "  globals.css already has the Contrast pass, skipped" -ForegroundColor Yellow
} else {
  Backup-File $cssPath "globals.css"
  $nl = if ($cur.Contains("`r`n")) { "`r`n" } else { "`n" }
  if (-not $cur.EndsWith("`n")) { $cur += $nl }
  $block = ($css -replace "`r?`n", $nl)
  [System.IO.File]::WriteAllText($cssPath, $cur + $block, $utf8)
  Write-Host "  added Contrast pass to src\app\globals.css" -ForegroundColor Green
}

# ---- 2) AntdProvider.tsx: same colors for Ant Design (Modal, Table) ----
$antPath = Join-Path $Admin "src\components\AntdProvider.tsx"
if (-not (Test-Path -LiteralPath $antPath)) { throw "Missing src\components\AntdProvider.tsx" }
$ant = [System.IO.File]::ReadAllText($antPath)
if ($ant.Contains("colorPrimary")) {
  Write-Host "  AntdProvider.tsx already patched, skipped" -ForegroundColor Yellow
} else {
  $old = 'token: { borderRadius: 8 },'
  if (-not $ant.Contains($old)) {
    Write-Host "  AntdProvider.tsx is not in the expected shape, left unchanged (the CSS part still works)" -ForegroundColor Yellow
  } else {
    Backup-File $antPath "AntdProvider.tsx"
    $nl = if ($ant.Contains("`r`n")) { "`r`n" } else { "`n" }
    $lines = @(
      'token: {',
      '            borderRadius: 8,',
      '            colorPrimary: dark ? "#90caf9" : "#1565c0",',
      '            colorBorder: dark ? "#3b4a78" : "#c3ccd9",',
      '            colorBorderSecondary: dark ? "#3b4a78" : "#c3ccd9",',
      '            colorBgContainer: dark ? "#172041" : "#ffffff",',
      '            colorBgElevated: dark ? "#172041" : "#ffffff",',
      '            colorTextSecondary: dark ? "#a9b4cf" : "#4a5568",',
      '          },'
    )
    $ant = $ant.Replace($old, ($lines -join $nl))
    [System.IO.File]::WriteAllText($antPath, $ant, $utf8)
    Write-Host "  patched src\components\AntdProvider.tsx" -ForegroundColor Green
  }
}

# ---- 3) the contrast test ----
$testPath = Join-Path $Admin "tests\contrast.test.mjs"
New-Item -ItemType Directory -Force -Path (Split-Path $testPath) | Out-Null
if (Test-Path -LiteralPath $testPath) { Backup-File $testPath "contrast.test.mjs" }
[System.IO.File]::WriteAllText($testPath, $testText, $utf8)
Write-Host "  wrote tests\contrast.test.mjs" -ForegroundColor Green

# ---- checks ----
if ($SkipChecks) {
  Write-Host "Checks skipped." -ForegroundColor Yellow
} elseif (-not (Test-Path (Join-Path $Admin "node_modules"))) {
  Write-Host "node_modules not found, checks skipped. Run 'npm install' in the admin folder, then 'npm run check'." -ForegroundColor Yellow
} else {
  Push-Location $Admin
  try {
    Write-Host "Running typecheck..." -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "Typecheck failed. Backups are in $backup" }
    Write-Host "Running tests..." -ForegroundColor Cyan
    npm test
    if ($LASTEXITCODE -ne 0) { throw "Tests failed. Backups are in $backup" }
  } finally { Pop-Location }
}

Write-Host ""
Write-Host "Done. If the admin is running (npm run dev) it reloads by itself." -ForegroundColor Green
Write-Host "Open http://localhost:3001 and try the light / dark button in the header."