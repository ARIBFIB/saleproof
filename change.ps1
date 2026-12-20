# change1.ps1 - SaleProof: install the chosen packages for the new features. No backups are created.
#
# Only package.json and package-lock.json of two apps change (npm does it). No source file is touched.
#   Backend\saleproof-api   : csv-writer, resend, croner, @oslojs/otp, ua-parser-js@1.0.42, decimal.js,
#                             bad-words, tldts, p-queue, tar  (+ @types/ua-parser-js as dev)
#   Frontend\saleproof-client: fuse.js
#
# Not installed on purpose (see the notes printed at the end):
#   payments, permissions library, audit log, SEO, WhatsApp, media extras
#
# Run from the Code2 folder or the repo root:   .\change1.ps1

$ErrorActionPreference = "Stop"
Write-Host "change1.ps1 (v3)" -ForegroundColor DarkGray

function Find-Folder([string]$rel) {
  foreach ($base in @((Get-Location).Path, (Join-Path (Get-Location).Path "saleproof"), $PSScriptRoot)) {
    if (-not $base) { continue }
    $p = Join-Path $base $rel
    if (Test-Path -LiteralPath (Join-Path $p "package.json")) { return (Resolve-Path -LiteralPath $p).Path }
  }
  return $null
}

$api = Find-Folder "Backend\saleproof-api"
$client = Find-Folder "Frontend\saleproof-client"
if (-not $api) { throw "Backend\saleproof-api not found. Run this script from the Code2 folder (or the repo root)." }
if (-not $client) { throw "Frontend\saleproof-client not found. Run this script from the Code2 folder (or the repo root)." }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is not installed." }
$nodeVersion = [version]((node -v).TrimStart("v"))
# p-queue and tar need Node 22 or newer (the API already needs 22.18).
if ($nodeVersion.Major -lt 22) { throw "Node 22 or newer is needed (you have $nodeVersion)." }

function Install-Packages([string]$dir, [string[]]$packages, [bool]$dev = $false) {
  Push-Location $dir
  try {
    $flag = "--save-prod"
    if ($dev) { $flag = "--save-dev" }
    Write-Host ("  npm install " + $flag + " " + ($packages -join " ")) -ForegroundColor DarkGray
    & npm.cmd install --no-audit --no-fund $flag @packages
    if ($LASTEXITCODE -ne 0) { throw "npm install failed in $dir" }
  } finally {
    Pop-Location
  }
}

Write-Host ""
Write-Host "== Backend\saleproof-api ==" -ForegroundColor Cyan

# 1 Orders / Inquiries inbox : CSV export of orders
# 2 Email notifications      : Resend (one small client; the key is kept in Integrations, encrypted)
# 4 Scheduled publishing     : Croner (small, no dependencies, ESM)
# 6 Two-factor sign-in       : @oslojs/otp (TOTP codes; works with our own sessions)
# 8 Shop analytics           : ua-parser-js pinned to 1.0.42 (MIT). Version 2 is AGPL, so it is NOT used.
# 11 Stock and coupons       : decimal.js (exact money maths)
# 12 Reviews and ratings     : bad-words (first filter; the admin still approves each review)
# 14 Custom domains          : tldts (checks that a domain name is valid)
# 16 Webhooks                : p-queue (limits parallel deliveries, retry later)
# 17 Automated backups       : tar (packs the uploads folder; croner above runs it)
Install-Packages $api @(
  "csv-writer",
  "resend",
  "croner",
  "@oslojs/otp",
  "ua-parser-js@1.0.42",
  "decimal.js",
  "bad-words",
  "tldts",
  "p-queue",
  "tar"
)
Install-Packages $api @("@types/ua-parser-js") $true

Write-Host ""
Write-Host "== Frontend\saleproof-client ==" -ForegroundColor Cyan

# 10 Shop search and filter : fuse.js (typo-tolerant search over the shop rows, in the browser)
Install-Packages $client @("fuse.js")

Write-Host ""
Write-Host "Done. Packages are installed." -ForegroundColor Green
Write-Host ""
Write-Host "Left out on purpose:" -ForegroundColor Yellow
Write-Host "  3  Payments       : the gateway depends on the country of the business (Stripe, PayPal, Square, Mollie are not open everywhere)."
Write-Host "                      Tell me the country / gateway first. Note: @stripe/stripe-js is browser-only; the server needs 'stripe'."
Write-Host "  5  Audit log      : Fastify already has pino; the log is kept in MongoDB, no new package."
Write-Host "  7  Permissions    : the roles (Owner / Editor / Viewer) are enough for now. @casl/ability can be added when per-shop rules are designed."
Write-Host "  9  SEO            : Next.js already has sitemap, metadata and OG images built in."
Write-Host "  13 WhatsApp       : a wa.me link needs no package. whatsapp-web.js and baileys are unofficial and can get the number banned."
Write-Host "  15 Media          : sharp is already installed and removes photo metadata."
Write-Host ""
Write-Host "Next: .\change2.ps1 will be the first real module (Orders inbox API)." -ForegroundColor Yellow