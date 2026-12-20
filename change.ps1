# change3.ps1 - SaleProof: make the GitHub CI "Lint" step pass. No backups are created.
#
#   EDIT Backend\saleproof-api\tests\thumb.test.mjs   the one lint ERROR (line 44): a line break before [fmt] is joined
#   EDIT Backend\saleproof-api\src\orders\mongoStore.ts   removes an unused import (a warning from change2)
#
# The other 8 lint messages are only warnings (<img> tags, hook dependencies, unused assignments).
# They do not fail CI and are left alone on purpose.
#
# Run from the Code2 folder or the repo root:   .\change3.ps1

$ErrorActionPreference = "Stop"
Write-Host "change3.ps1 (v1) - CI lint fix" -ForegroundColor DarkGray

function Find-Folder([string]$rel) {
  foreach ($base in @((Get-Location).Path, (Join-Path (Get-Location).Path "saleproof"), $PSScriptRoot)) {
    if (-not $base) { continue }
    $p = Join-Path $base $rel
    if (Test-Path -LiteralPath (Join-Path $p "package.json")) { return (Resolve-Path -LiteralPath $p).Path }
  }
  return $null
}

$api = Find-Folder "Backend\saleproof-api"
if (-not $api) { throw "Backend\saleproof-api not found. Run this script from the Code2 folder (or the repo root)." }
$root = (Get-Item -LiteralPath $api).Parent.Parent.FullName

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Text([string]$path) { return [System.IO.File]::ReadAllText($path, $utf8) }
function Write-Text([string]$path, [string]$text) { [System.IO.File]::WriteAllText($path, $text, $utf8) }

# ---- 1. thumb.test.mjs : join "...})" + newline + "[fmt]()" + newline + ".toBuffer();" into one line ----
$thumbPath = Join-Path $api "tests\thumb.test.mjs"
if (-not (Test-Path -LiteralPath $thumbPath)) { throw "tests\thumb.test.mjs not found in $api" }
$thumb = Read-Text $thumbPath
$pattern = '\r?\n[ \t]+\[fmt\]\(\)\r?\n[ \t]+\.toBuffer\(\);'
$count = [regex]::Matches($thumb, $pattern).Count
if ($count -eq 1) {
  $thumb = [regex]::Replace($thumb, $pattern, '[fmt]().toBuffer();')
  Write-Text $thumbPath $thumb
  Write-Host "  tests\thumb.test.mjs : fixed" -ForegroundColor Green
} elseif ($thumb.Contains("[fmt]().toBuffer();")) {
  Write-Host "  tests\thumb.test.mjs : already fixed, skipped" -ForegroundColor DarkGray
} else {
  throw "tests\thumb.test.mjs : the lines to fix were not found (found $count), so nothing was changed."
}

# ---- 2. mongoStore.ts : drop the unused OrderKind import ----
$storePath = Join-Path $api "src\orders\mongoStore.ts"
if (Test-Path -LiteralPath $storePath) {
  $store = Read-Text $storePath
  $old = 'type OrderFilter, type OrderKind, type OrderRecord'
  if ($store.Contains($old)) {
    Write-Text $storePath $store.Replace($old, 'type OrderFilter, type OrderRecord')
    Write-Host "  src\orders\mongoStore.ts : unused import removed" -ForegroundColor Green
  } else {
    Write-Host "  src\orders\mongoStore.ts : nothing to change" -ForegroundColor DarkGray
  }
} else {
  Write-Host "  src\orders\mongoStore.ts : not found (change2.ps1 not run yet?), skipped" -ForegroundColor Yellow
}

# ---- 3. Run the same lint CI runs ----
Write-Host ""
if (-not (Test-Path -LiteralPath (Join-Path $root "node_modules"))) {
  Write-Host "The repo root has no node_modules yet, so lint was not run. Run these once, then lint:" -ForegroundColor Yellow
  Write-Host "  cd `"$root`"; npm install; npm run lint"
  return
}
Write-Host "Running lint (same as CI)..." -ForegroundColor Cyan
Push-Location $root
try {
  & npm.cmd run lint
  $code = $LASTEXITCODE
} finally {
  Pop-Location
}
Write-Host ""
if ($code -eq 0) {
  Write-Host "Done. Lint has no errors (warnings may still be listed above). Commit and push; CI should turn green." -ForegroundColor Green
} else {
  Write-Host "Lint still reports an error. Copy the output above and send it to me." -ForegroundColor Red
}
Write-Host ""
Write-Host "Next: .\change4.ps1 will be the Orders screen in the admin (list, filters, status, CSV button)." -ForegroundColor Yellow