# run-all.ps1  -  starts SaleProof API (4000), Admin (3001) and Client (3002) together.
# Put this file in Code2 and run:   .\run-all.ps1
# Options:  .\run-all.ps1 -SkipClient     (API + Admin only)
#           .\run-all.ps1 -NoBrowser      (do not open the browser)

param(
  [switch]$SkipClient,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"

# ---- find the repo root (works if this file sits in Code2 or inside the repo) ----
if (Test-Path (Join-Path $PSScriptRoot "Backend\saleproof-api")) { $Root = $PSScriptRoot }
elseif (Test-Path (Join-Path $PSScriptRoot "saleproof\Backend\saleproof-api")) { $Root = Join-Path $PSScriptRoot "saleproof" }
else { throw "Repo not found. Clone it first: git clone --depth 1 https://github.com/ARIBFIB/saleproof" }

$Api    = Join-Path $Root "Backend\saleproof-api"
$Admin  = Join-Path $Root "Frontend\saleproof-admin"
$Client = Join-Path $Root "Frontend\saleproof-client"

# ---- check Node ----
$nodeV = (node -v) -replace "v", ""
if ([version]$nodeV -lt [version]"22.18.0") { throw "Node $nodeV is too old. Need 22.18.0 or newer." }
Write-Host "Node $nodeV OK" -ForegroundColor Green

# ---- backend .env ----
$apiEnv = Join-Path $Api ".env"
if (-not (Test-Path $apiEnv)) {
  Copy-Item (Join-Path $Api ".env.example") $apiEnv
  Write-Host "Created $apiEnv" -ForegroundColor Yellow
  Write-Host "Open it, fill MONGODB_URI and SECRETS_KEY, then run this script again." -ForegroundColor Yellow
  notepad $apiEnv
  exit 1
}
$uriLine = Select-String -Path $apiEnv -Pattern '^\s*MONGODB_URI\s*=\s*\S+' -Quiet
if (-not $uriLine) { throw "MONGODB_URI is empty in $apiEnv. Fill it and run again." }

# ---- admin .env.local (only created if missing, never overwritten) ----
$adminEnv = Join-Path $Admin ".env.local"
if (-not (Test-Path $adminEnv)) {
  @(
    "NEXT_PUBLIC_API_URL=http://localhost:4000",
    "NEXT_PUBLIC_CLIENT_URL=http://localhost:3002",
    "NEXT_PUBLIC_AUTH_MODE=api"
  ) | Set-Content -Path $adminEnv -Encoding ASCII
  Write-Host "Created $adminEnv" -ForegroundColor Yellow
}

# ---- start one app in its own window ----
function Start-App($Title, $Dir) {
  $cmd = "`$Host.UI.RawUI.WindowTitle='$Title'; Set-Location -LiteralPath '$Dir'; if (-not (Test-Path 'node_modules')) { npm install }; npm run dev"
  Start-Process powershell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "`"$cmd`"")
  Write-Host "Started $Title" -ForegroundColor Cyan
}

Start-App "SaleProof API :4000"    $Api
Start-Sleep -Seconds 3
Start-App "SaleProof Admin :3001"  $Admin
if (-not $SkipClient) { Start-App "SaleProof Client :3002" $Client }

Write-Host ""
Write-Host "API    http://localhost:4000"
Write-Host "Admin  http://localhost:3001"
if (-not $SkipClient) { Write-Host "Client http://localhost:3002" }
Write-Host "First run may take a few minutes (npm install). Close a window to stop that app." -ForegroundColor Gray

if (-not $NoBrowser) {
  Start-Sleep -Seconds 20
  Start-Process "http://localhost:3001"
  if (-not $SkipClient) { Start-Process "http://localhost:3002" }
}