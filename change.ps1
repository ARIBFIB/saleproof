# change3.ps1 - saleproof-nest coverage + include saleproof-nest in root typecheck / test
#
# What it changes (no backups are created):
#   Backend\saleproof-nest\package.json
#     + devDependency @vitest/coverage-v8 (same major as vitest)
#     + script  "test:coverage": "vitest run --coverage"
#   package.json (root)
#     "typecheck" and "test" now also run Backend/saleproof-nest
#     (so `npm run check` covers all 4 apps)
# Then runs npm install in saleproof-nest and checks: npm run typecheck, npm test (root).
#
# Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run (from the Code2 folder):  powershell -ExecutionPolicy Bypass -File .\change3.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find Code2 root ----
$root = $null
foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $root) {
        if ((Test-Path -LiteralPath (Join-Path $d 'package.json')) -and (Test-Path -LiteralPath (Join-Path $d 'Backend\saleproof-nest\package.json'))) { $root = $d }
        $d = Split-Path -Parent $d
    }
}
if (-not $root) { Write-Host 'Could not find Code2 root (Backend\saleproof-nest). Run this inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Root: ' + $root) -ForegroundColor Cyan

function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

$rootPkgPath = Join-Path $root 'package.json'
$nestDir     = Join-Path $root 'Backend\saleproof-nest'
$nestPkgPath = Join-Path $nestDir 'package.json'

$rootPkg = [IO.File]::ReadAllText($rootPkgPath)
$nestPkg = [IO.File]::ReadAllText($nestPkgPath)

# ---- check everything first ----
$tcOld = 'npm --prefix Frontend/saleproof-client run typecheck'
$tcNew = $tcOld + ' && npm --prefix Backend/saleproof-nest run typecheck'
$tsOld = 'npm --prefix Frontend/saleproof-client test'
$tsNew = $tsOld + ' && npm --prefix Backend/saleproof-nest test'

$doRoot = $true
if ($rootPkg.Contains('Backend/saleproof-nest run typecheck')) {
    Write-Host 'Root scripts already include saleproof-nest, skipping.' -ForegroundColor DarkGray
    $doRoot = $false
} else {
    if ((Count-Of $rootPkg $tcOld) -ne 1 -or (Count-Of $rootPkg $tsOld) -ne 1) {
        Write-Host 'Root package.json "typecheck" / "test" scripts do not look as expected. Nothing changed.' -ForegroundColor Red; exit 1
    }
}

$doNestScript = $true
if ($nestPkg.Contains('"test:coverage"')) {
    Write-Host 'saleproof-nest already has test:coverage, skipping script.' -ForegroundColor DarkGray
    $doNestScript = $false
} elseif ((Count-Of $nestPkg '"test:watch":') -ne 1) {
    Write-Host 'saleproof-nest package.json does not look as expected ("test:watch" script missing). Nothing changed.' -ForegroundColor Red; exit 1
}

# ---- apply ----
if ($doRoot) {
    $rootPkg = $rootPkg.Replace($tcOld, $tcNew).Replace($tsOld, $tsNew)
    [IO.File]::WriteAllText($rootPkgPath, $rootPkg, $utf8)
    Write-Host 'Root: typecheck and test now include saleproof-nest' -ForegroundColor Green
}

if ($doNestScript) {
    $nl = if ($nestPkg.Contains("`r`n")) { "`r`n" } else { "`n" }
    $eval = {
        param($m)
        $m.Groups[1].Value + '"test:coverage": "vitest run --coverage",' + $nl + $m.Value
    }
    $rx = New-Object System.Text.RegularExpressions.Regex('(?m)^([ \t]*)"test:watch":')
    $nestPkg = $rx.Replace($nestPkg, $eval, 1)
    [IO.File]::WriteAllText($nestPkgPath, $nestPkg, $utf8)
    Write-Host 'saleproof-nest: added script test:coverage' -ForegroundColor Green
}

# ---- install coverage tool (also installs nest dependencies) ----
Write-Host 'npm install -D @vitest/coverage-v8@5 (saleproof-nest)' -ForegroundColor Cyan
Push-Location $nestDir
try {
    & npm install -D '@vitest/coverage-v8@5' --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Write-Host 'npm install failed in saleproof-nest. Fix the error and run this script again.' -ForegroundColor Red; exit 1 }
} finally { Pop-Location }

# ---- verify ----
Push-Location $root
try {
    Write-Host 'Check: npm run typecheck (all apps)' -ForegroundColor Cyan
    & npm run typecheck
    Write-Host 'Check: npm test (all apps)' -ForegroundColor Cyan
    & npm test
} finally { Pop-Location }

Write-Host 'Done. change3 applied. Coverage: npm --prefix Backend/saleproof-nest run test:coverage' -ForegroundColor Green