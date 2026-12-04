# SaleProof Admin - change18.ps1  (Module: Feature Toggles - Downloads page and Item-page ad toggles, wired to the client)
# Run from the saleproof-admin folder:  .\change18.ps1
# Also patches ..\saleproof-client (toggles are read there).
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ("_backup\change18-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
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

Write-Host "=== change18: Feature Toggles improvements ===" -ForegroundColor Cyan
$p0_0o = @'
  { key: "ad-side", label: "Sidebar ad"
'@
$p0_0n = @'
  { key: "ad-detail", label: "Ad on item page", desc: "An ad at the bottom of every item page.", group: "Ad slots", on: true },
  { key: "ad-side", label: "Sidebar ad"
'@
$p0_1o = @'
  { key: "pwa", label: "Install app prompt"
'@
$p0_1n = @'
  { key: "downloads", label: "Downloads page", desc: "Show the App Downloads page and its links on the client site.", group: "Experience", on: true },
  { key: "pwa", label: "Install app prompt"
'@
Add-Patch "src\lib\features.ts" 'key: "ad-detail"' @(
  ,@($p0_0o, $p0_0n)
  ,@($p0_1o, $p0_1n)
)
$p1_0o = @'
const detailAd = pickAd(site, shop.id, "detail");
'@
$p1_0n = @'
const detailAd = feature(site, "ad-detail", true) ? pickAd(site, shop.id, "detail") : null;
'@
Add-Patch "..\saleproof-client\src\app\s\[sub]\item\[i]\page.tsx" '"ad-detail"' @(
  ,@($p1_0o, $p1_0n)
)
$p2_0o = @'
import { getLang, tr } from "@/lib/i18n";
'@
$p2_0n = @'
import { getLang, tr } from "@/lib/i18n";
import { feature } from "@/lib/settings";
'@
$p2_1o = @'
const list = (site.downloads ?? []).filter(
'@
$p2_1n = @'
const list = (feature(site, "downloads", true) ? site.downloads ?? [] : []).filter(
'@
Add-Patch "..\saleproof-client\src\app\downloads\page.tsx" '"downloads", true' @(
  ,@($p2_0o, $p2_0n)
  ,@($p2_1o, $p2_1n)
)
$p3_0o = @'
{(site.downloads ?? []).length > 0 ? (
'@
$p3_0n = @'
{feature(site, "downloads", true) && (site.downloads ?? []).length > 0 ? (
'@
Add-Patch "..\saleproof-client\src\app\page.tsx" 'feature(site, "downloads"' @(
  ,@($p3_0o, $p3_0n)
)
$p4_0o = @'
{site.downloads && site.downloads.length > 0 ? <Link
'@
$p4_0n = @'
{feature(site, "downloads", true) && site.downloads && site.downloads.length > 0 ? <Link
'@
Add-Patch "..\saleproof-client\src\components\ShopFrame.tsx" 'feature(site, "downloads"' @(
  ,@($p4_0o, $p4_0n)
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
Write-Host "Next: open http://localhost:3001/feature-toggles, find Downloads page and Ad on item page, publish, then Export site data." -ForegroundColor Cyan