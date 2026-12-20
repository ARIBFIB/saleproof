# change3.ps1 - Remove unused packages from saleproof-api
#
# package.json lists 9 packages that no file in src, tests or scripts uses (checked by searching the code):
#   @oslojs/otp, bad-words, croner, csv-writer, p-queue, resend, tldts, ua-parser-js, @types/ua-parser-js
# They were most likely added for modules that are not built yet (2-step sign-in, email, schedules). Unused packages
# make installs slower and add code that must be kept up to date and checked for security problems.
#
# What it does (Backend\saleproof-api):
#   1. searches src, tests and scripts: if any of these packages IS used, it stops and changes nothing
#   2. runs  npm uninstall <the packages>   (this edits package.json and package-lock.json; nothing new is downloaded)
#
# When a future module needs one of them, install it again then:  npm install resend
# To keep some now, add -Keep:   .\change3.ps1 -Keep resend,@oslojs/otp
#
# No backup is made (as you asked). Needs npm on this PC.
# Run (from Code2 or any folder inside it):  powershell -ExecutionPolicy Bypass -File .\change3.ps1
# Optional: add -Check to run typecheck + tests afterwards.

param([switch]$Check, [string[]]$Keep = @())

$ErrorActionPreference = 'Stop'

function Find-Root([string]$rel, [string]$leaf) {
    $here = $PSScriptRoot
    if (-not $here) { $here = (Get-Location).Path }
    foreach ($start in @($here, (Get-Location).Path)) {
        $d = $start
        while ($d) {
            $try = Join-Path $d $rel
            if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { return $try }
            if ((Split-Path -Leaf $d) -eq $leaf -and (Test-Path -LiteralPath (Join-Path $d 'package.json'))) { return $d }
            $d = Split-Path -Parent $d
        }
    }
    return $null
}

$api = Find-Root 'Backend\saleproof-api' 'saleproof-api'
if (-not $api) { Write-Host 'Could not find Backend\saleproof-api. Run this script from the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('saleproof-api: ' + $api) -ForegroundColor Cyan

$candidates = @('@oslojs/otp', 'bad-words', 'croner', 'csv-writer', 'p-queue', 'resend', 'tldts', 'ua-parser-js', '@types/ua-parser-js')

# ---- which of them are really listed in package.json ----
$pkg = Get-Content -LiteralPath (Join-Path $api 'package.json') -Raw | ConvertFrom-Json
$listed = @()
foreach ($section in @('dependencies', 'devDependencies')) {
    if ($pkg.$section) { $listed += $pkg.$section.PSObject.Properties.Name }
}
$remove = @($candidates | Where-Object { ($listed -contains $_) -and ($Keep -notcontains $_) })
if ($remove.Count -eq 0) { Write-Host 'Nothing to remove (already done, or all kept).' -ForegroundColor Yellow; exit 0 }

# ---- safety: is any of them used in the code? ----
$dirs = @('src', 'tests', 'scripts') | ForEach-Object { Join-Path $api $_ } | Where-Object { Test-Path -LiteralPath $_ }
$files = @(Get-ChildItem -Path $dirs -Recurse -File | Where-Object { @('.ts', '.mjs', '.js', '.cjs') -contains $_.Extension })
$used = @()
foreach ($p in $remove) {
    $name = $p
    if ($p -eq '@types/ua-parser-js') { $name = 'ua-parser-js' }
    $pat = "[`"']" + [regex]::Escape($name) + "(/|[`"'])"
    foreach ($f in $files) {
        if (Select-String -LiteralPath $f.FullName -Pattern $pat -Quiet) { $used += ($p + '  <-  ' + $f.FullName.Substring($api.Length + 1)); break }
    }
}
if ($used.Count -gt 0) {
    Write-Host 'These packages ARE used in the code, so nothing was changed:' -ForegroundColor Red
    $used | ForEach-Object { Write-Host ('  ' + $_) -ForegroundColor Yellow }
    Write-Host 'Run again with -Keep for those names.' -ForegroundColor Yellow
    exit 1
}
Write-Host ('Searched ' + $files.Count + ' code files. Not used anywhere: ' + ($remove -join ', ')) -ForegroundColor Cyan

# ---- remove ----
Push-Location $api
try {
    & npm uninstall @remove --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Write-Host 'npm uninstall failed. Check the message above.' -ForegroundColor Red; exit 1 }
    Write-Host ''
    Write-Host ('change3 applied. Removed: ' + ($remove -join ', ')) -ForegroundColor Green
    Write-Host 'package.json and package-lock.json changed. Commit both together.' -ForegroundColor Cyan

    if ($Check) {
        Write-Host 'typecheck...' -ForegroundColor Cyan
        & npm run typecheck
        if ($LASTEXITCODE -ne 0) { Write-Host 'Typecheck failed.' -ForegroundColor Red; exit 1 }
        Write-Host 'tests...' -ForegroundColor Cyan
        & npm test
        if ($LASTEXITCODE -ne 0) { Write-Host 'Tests failed.' -ForegroundColor Red; exit 1 }
        Write-Host 'Typecheck and tests passed.' -ForegroundColor Green
    }
} finally { Pop-Location }