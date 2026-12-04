# change32.ps1 - Fix "querySrv ECONNREFUSED" (DNS), then create the Owner
# If the network's DNS cannot find the Atlas address, the backend now asks 8.8.8.8 / 1.1.1.1 instead.
# Windows settings are not changed. Run from saleproof-admin:  powershell -ExecutionPolicy Bypass -File .\change32.ps1

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$api = Join-Path (Split-Path -Parent (Split-Path -Parent $here)) 'Backend\saleproof-api'
$db = Join-Path $api 'src\db.ts'
if (-not (Test-Path -LiteralPath $db)) { Write-Host "Not found: $db" -ForegroundColor Red; exit 1 }
$text = [IO.File]::ReadAllText($db).Replace("`r`n", "`n")

if ($text.Contains('useWorkingDns')) { Write-Host "Fix already applied." }
else {
    $imp = 'import mongoose from "mongoose";'
    $sig = 'export async function connectDb(config: Config): Promise<void> {'
    if (-not ($text.Contains($imp) -and $text.Contains($sig))) { Write-Host "Expected text not found. Nothing changed." -ForegroundColor Red; exit 1 }
    $helper = @'
// Some home and office DNS servers refuse the SRV lookup that mongodb+srv:// needs.
async function useWorkingDns(uri: string): Promise<void> {
  if (!uri.startsWith("mongodb+srv://")) return;
  const host = new URL(uri).hostname;
  try {
    await dns.resolveSrv("_mongodb._tcp." + host);
  } catch {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

'@
    $new = $text.Replace($imp, "import { promises as dns } from `"node:dns`";`n" + $imp)
    $new = $new.Replace($sig, $helper.Replace("`r`n", "`n") + "`n" + $sig + "`n  await useWorkingDns(config.mongoUri);")
    $bak = Join-Path $api ('_backup\change32-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Force -Path $bak | Out-Null
    Copy-Item -LiteralPath $db -Destination $bak
    [IO.File]::WriteAllText($db, $new, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Updated src\db.ts" -ForegroundColor Green
}

$start = (Get-Location).Path
Set-Location -LiteralPath $api
try {
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "typecheck failed" }
    Write-Host "`nCreate the Owner (password: 10 characters or more)." -ForegroundColor Cyan
    & npm run create-owner
    if ($LASTEXITCODE -ne 0) { throw "Owner not saved" }
} catch {
    Write-Host ($_.Exception.Message + ". Send me the output above.") -ForegroundColor Red
    exit 1
} finally {
    Set-Location -LiteralPath $start
}
Write-Host "`nOwner saved. Now run change31.ps1 and press Enter." -ForegroundColor Cyan