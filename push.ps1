# push-latest.ps1 - commit and push the latest code.
# Run from the Code2 folder:   powershell -ExecutionPolicy Bypass -File .\push-latest.ps1
#
# Default: commits only the Page Access change (6 files), so your deleted change*.ps1 files,
# push.ps1, pull.ps1 and change.ps1 are left alone.
# To commit EVERYTHING that git status shows, run it with -All:
#   powershell -ExecutionPolicy Bypass -File .\push-latest.ps1 -All

param(
  [switch]$All,
  [string]$Message = "admin: Page Access on the backend in api mode (GET/PUT /admin/permissions), no page flashes open while rules load"
)

$ErrorActionPreference = "Continue"

function Run-Git {
  & git @args
  if ($LASTEXITCODE -ne 0) { throw ("git " + ($args -join " ") + " failed (exit code " + $LASTEXITCODE + ")") }
}

$top = (& git rev-parse --show-toplevel 2>$null)
if (-not $top) { throw "This is not a git folder. Open PowerShell in Code2." }
Set-Location $top

$branch = (& git rev-parse --abbrev-ref HEAD).Trim()
Write-Host "Folder: $top"
Write-Host "Branch: $branch"

# Make sure nobody else pushed first.
Run-Git fetch origin
$behind = [int](& git rev-list --count "HEAD..origin/$branch")
if ($behind -gt 0) { throw "origin/$branch has $behind newer commit(s). Run: git pull --rebase   then run this script again." }

if ($All) {
  Run-Git add -A
} else {
  $files = @(
    "Frontend/saleproof-admin/src/components/AccessGate.tsx",
    "Frontend/saleproof-admin/src/components/AuthGuard.tsx",
    "Frontend/saleproof-admin/src/components/PageAccess.tsx",
    "Frontend/saleproof-admin/src/lib/permissions.ts",
    "Frontend/saleproof-admin/src/lib/access.ts",
    "Frontend/saleproof-admin/tests/access.test.mjs"
  )
  foreach ($f in $files) {
    if (-not (Test-Path $f)) { throw "Missing file: $f" }
  }
  Run-Git add -- @files
}

$staged = (& git diff --cached --name-only)
if (-not $staged) { Write-Host "Nothing to commit. Already up to date."; return }

Write-Host ""
Write-Host "Will commit these files:"
$staged | ForEach-Object { Write-Host "  $_" }
Write-Host ""

Run-Git commit -m $Message
Run-Git push origin $branch

Write-Host ""
Write-Host "Pushed to origin/$branch."
$left = (& git status --short)
if ($left) {
  Write-Host "Not included in this push (still on your computer):"
  $left | ForEach-Object { Write-Host "  $_" }
}