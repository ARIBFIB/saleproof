# change31.ps1 - Does everything in one go: settings (if needed), starts backend and admin, opens the browser.
# One file, nothing else needed. Run it any day you want to start the project.

$ErrorActionPreference = 'Stop'
$admin = $PSScriptRoot
if (-not $admin) { $admin = (Get-Location).Path }
$api = Join-Path (Split-Path -Parent (Split-Path -Parent $admin)) 'Backend\saleproof-api'
$envPath = Join-Path $api '.env'
if (-not (Test-Path -LiteralPath (Join-Path $api 'src\create-owner.ts'))) { Write-Host "saleproof-api not found or change28 not applied." -ForegroundColor Red; exit 1 }

$ready = (Test-Path -LiteralPath $envPath) -and (Select-String -LiteralPath $envPath -Pattern '^MONGODB_URI="?mongodb(\+srv)?://[^<>]+$' -Quiet)
$again = ''
if ($ready) { $again = Read-Host "Settings are already saved. Press Enter to start, or type R to enter them again" }
if ((-not $ready) -or ($again -eq 'r')) {
    Write-Host "Atlas > Connect > Drivers: copy the string that starts with mongodb+srv://"
    $uri = (Read-Host "Paste it here").Trim().Trim('"').Trim("'")
    $uri = $uri -replace '^MONGODB_URI\s*=\s*', ''
    if ($uri -notmatch '^mongodb(\+srv)?://') { Write-Host "That is not a MongoDB connection string. Nothing changed." -ForegroundColor Red; exit 1 }
    if ($uri.Contains('<db_username>')) {
        $user = (Read-Host "Database username (from Atlas > Database & Network Access)").Trim()
        if (-not $user) { Write-Host "No username. Nothing changed." -ForegroundColor Red; exit 1 }
        $uri = $uri.Replace('<db_username>', [uri]::EscapeDataString($user))
    }
    if ($uri -match '<db_password>|<password>') {
        $found = $Matches[0]
        $pw = Read-Host "Database user password"
        if (-not $pw) { Write-Host "No password. Nothing changed." -ForegroundColor Red; exit 1 }
        $uri = $uri.Replace($found, [uri]::EscapeDataString($pw))
    }
    if ($uri -match '[<>]') { Write-Host "The string still has < > parts. Nothing changed." -ForegroundColor Red; exit 1 }

    $envPath = Join-Path $api '.env'
    if (Test-Path -LiteralPath $envPath) {
        $bak = Join-Path $api ('_backup\change29-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
        New-Item -ItemType Directory -Force -Path $bak | Out-Null
        Copy-Item -LiteralPath $envPath -Destination (Join-Path $bak '.env')
    }
    $lines = @(
        "MONGODB_URI=$uri",
        'MONGODB_DB=saleproof',
        'PORT=4000',
        'HOST=127.0.0.1',
        'CORS_ORIGINS=http://localhost:3001,http://localhost:3002',
        'LOG_LEVEL=info'
)
    # quotes keep characters such as # inside the value
    $lines[0] = 'MONGODB_URI="' + $uri + '"'
    [IO.File]::WriteAllText($envPath, (($lines -join "`n") + "`n"), (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ".env written." -ForegroundColor Green

    Write-Host "`nNow create the Owner (password: 10 characters or more)."
    $start = (Get-Location).Path
    Set-Location -LiteralPath $api
    try { & npm run create-owner; $code = $LASTEXITCODE } finally { Set-Location -LiteralPath $start }
    if ($code -ne 0) { Write-Host "Owner not saved. Send me the message above (without the connection string)." -ForegroundColor Red; exit 1 }
}

function Test-Url([string]$u) {
    try { Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 20 | Out-Null; return $true } catch { return $false }
}
function Wait-Url([string]$u) {
    foreach ($i in 1..30) { if (Test-Url $u) { return $true }; Start-Sleep -Seconds 2 }
    return $false
}

if (Test-Url 'http://localhost:4000/health') { Write-Host "Backend already running." }
else {
    Write-Host "Starting backend (a new window opens)..."
    Start-Process powershell -WorkingDirectory $api -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', 'npm run dev'
}
if (-not (Wait-Url 'http://localhost:4000/health')) {
    Write-Host "Backend did not start. Send a screenshot of the new backend window." -ForegroundColor Red
    exit 1
}
Write-Host "Backend OK, database connected." -ForegroundColor Green

if (Test-Url 'http://localhost:3001/login') { Write-Host "Admin already running." }
else {
    Write-Host "Starting admin (a new window opens)..."
    Start-Process powershell -WorkingDirectory $admin -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', 'npm run dev'
}
if (-not (Wait-Url 'http://localhost:3001/login')) {
    Write-Host "Admin did not start. Send a screenshot of the new admin window." -ForegroundColor Red
    exit 1
}
Start-Process 'http://localhost:3001/login'
Write-Host "Done. Sign in with the Owner email and password. Keep the two new windows open." -ForegroundColor Cyan