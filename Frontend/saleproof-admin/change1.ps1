# SaleProof Admin - change13.ps1  (Module 2: export published data only)
# Run from the saleproof-admin folder:  .\change13.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ("_backup\change13-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$plan = @{}
$problems = @()

# Prepares a change in memory. Nothing is written until every file matches.
function Add-Patch([string]$rel, [string]$marker, [object[]]$pairs) {
  $full = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $full)) { $script:problems += "$rel : file not found"; return }
  $raw = [System.IO.File]::ReadAllText($full)
  if ($raw.Contains($marker)) { Write-Host "  [skip] $rel already patched" -ForegroundColor DarkGray; return }
  $text = $raw.Replace("`r`n", "`n")
  foreach ($p in $pairs) {
    $old = [string]$p[0]
    $count = ($text.Split([string[]]@($old), [System.StringSplitOptions]::None)).Length - 1
    if ($count -ne 1) { $script:problems += "$rel : expected 1 match, found $count : $old"; return }
    $text = $text.Replace($old, [string]$p[1])
  }
  if ($raw.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
  $script:plan[$rel] = $text
}

Write-Host "=== change13: export published data only ===" -ForegroundColor Cyan
$x = "src\components\ExportSiteData.tsx"
Add-Patch $x "loadPending" @(
  ,@('import { loadDraft as loadDraftFeatures, loadLive as loadLiveFeatures } from "@/lib/features";', "import { loadLive as loadLiveFeatures } from `"@/lib/features`";`nimport { loadPending } from `"@/lib/releases`";")
  ,@('import { loadDraftContent, loadDraftTheme, loadLiveContent, loadLiveTheme, type Pair } from "@/lib/live";', 'import { loadLiveContent, loadLiveTheme, type Pair } from "@/lib/live";')
  ,@('// Saved drafts count too, so what you see in the admin is what the client shows.', '// Only published (live) data is exported. Drafts wait for Publish Center.')
  ,@("    const draftText = loadDraftContent();`n", '')
  ,@('draftText[e.key] ?? liveText[e.key]', 'liveText[e.key]')
  ,@(', ...(loadDraftTheme() ?? {}) };', ' };')
  ,@('const features = { ...loadLiveFeatures(), ...loadDraftFeatures() };', 'const features = loadLiveFeatures();')
  ,@('datasets.find((x) => x.id === assign[shop.id]);', 'datasets.find((x) => x.id === assign[shop.id] && x.published);')
  ,@("      assign,`n", "      assign: Object.fromEntries(Object.entries(assign).filter(([, id]) => id in used)),`n")
  ,@('setMsg("Downloaded site-data.json with "', "const waiting = loadPending().length;`n      setMsg((waiting > 0 ? `"Note: `" + waiting + `" unpublished draft group(s) were NOT included. Publish them first if needed. `" : `"`") + `"Downloaded site-data.json with `"")
  ,@('It carries shops, data, ads,', 'Only published changes are included (shops and ads are always current). It carries shops, data, ads,')
)

# Component design, background and border: export the LIVE choice, not the draft
Add-Patch "src\lib\buttons.ts" "const cfg = readButton(COMPONENTS_LIVE_KEY)" @(
  ,@("export function exportComponents() {`n  const cfg = loadButtonConfig();", "export function exportComponents() {`n  const cfg = readButton(COMPONENTS_LIVE_KEY) ?? DEFAULT_BUTTON;`n  const livePrimary = loadLiveTheme()?.primary;")
  ,@('vars: buttonVars(cfg, themePrimary()),', 'vars: buttonVars(cfg, isHex(livePrimary) ? livePrimary : DEFAULT_ACCENT),')
)
Add-Patch "src\lib\backgrounds.ts" "const cfg = readBackground(BACKGROUND_LIVE_KEY) ??" @(
  ,@("export function exportBackground() {`n  const cfg = loadBackgroundConfig();", "export function exportBackground() {`n  const cfg = readBackground(BACKGROUND_LIVE_KEY) ?? DEFAULT_BACKGROUND;")
)
Add-Patch "src\lib\borders.ts" "const cfg = read(BORDER_LIVE_KEY) ??" @(
  ,@("export function exportBorder() {`n  const cfg = loadBorderConfig();", "export function exportBorder() {`n  const cfg = read(BORDER_LIVE_KEY) ?? DEFAULT_BORDER;")
)

if ($problems.Count -gt 0) {
  Write-Host "STOPPED. No file was changed." -ForegroundColor Red
  $problems | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
  exit 1
}

foreach ($rel in $plan.Keys) {
  $full = Join-Path $root $rel
  $copy = Join-Path $backup $rel
  New-Item -ItemType Directory -Path (Split-Path -Parent $copy) -Force | Out-Null
  Copy-Item -LiteralPath $full -Destination $copy -Force
  [System.IO.File]::WriteAllText($full, $plan[$rel], $utf8)
  Write-Host "  [OK] $rel" -ForegroundColor Green
}

Write-Host "TypeScript check..." -ForegroundColor Yellow
cmd /c "npx tsc --noEmit 2>&1"
if ($LASTEXITCODE -eq 0) { Write-Host "No TypeScript errors." -ForegroundColor Green }
else { Write-Host "TypeScript errors above. Send me the output." -ForegroundColor Red }
if ($plan.Count -gt 0) { Write-Host "Backup: $backup" -ForegroundColor DarkGray }