# change2.ps1 - SaleProof API, step 1b: tests must not fail just because the PC is busy
#
# WHY: one test (datasets, 503 instead of 403) failed on a busy PC. 503 is the server's own "I am overloaded" guard
# (src\http\performance.ts). It fires when the server is more than 1 second late to its own timers. A test run starts many
# test files at once and hashes passwords, so on a slow or busy PC that can happen. It has nothing to do with change1.
#
# WHAT IT DOES (Backend\saleproof-api, no new npm package, no change to the real server):
#   package.json        "npm test" now loads tests\test.env first
#   tests\test.env      switches the overload guard off for tests only (the guard keeps its own tests in perf.test.mjs)
#
# No backup files are made. Git is the backup: the script stops if package.json has uncommitted edits.
# All-or-nothing, safe to run twice.
# Run from Code2:   powershell -ExecutionPolicy Bypass -File .\change2.ps1
# Options:  -SkipTests   -Force

param([switch]$SkipTests, [switch]$Force)

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find Backend\saleproof-api ----
$api = $null
$starts = @((Get-Location).Path)
if ($PSScriptRoot) { $starts += $PSScriptRoot }
foreach ($start in $starts) {
    $d = $start
    while ($d -and -not $api) {
        foreach ($rel in @('Backend\saleproof-api', 'saleproof\Backend\saleproof-api')) {
            $try = Join-Path $d $rel
            if (-not $api -and (Test-Path -LiteralPath (Join-Path $try 'package.json'))) { $api = (Resolve-Path -LiteralPath $try).Path }
        }
        $d = Split-Path -Parent $d
    }
}
if (-not $api) { Write-Host 'Could not find Backend\saleproof-api. Run this from the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Backend: ' + $api) -ForegroundColor Cyan

function Read-File([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-File([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}
function Norm([string]$s) { return $s.Replace("`r`n", "`n") }

# ---- the edits: exact old text -> new text ----
$edits = New-Object System.Collections.ArrayList
$o = @'
    "test": "node --test \"tests/**/*.test.mjs\"",
'@
$n = @'
    "test": "node --env-file=tests/test.env --test \"tests/**/*.test.mjs\"",
'@
[void]$edits.Add([pscustomobject]@{ Path = 'package.json'; Old = (Norm $o); New = (Norm $n) })
# ---- new files ----
$newFiles = [ordered]@{}
$t = @'
# Loaded only by "npm test" (see package.json). Not used by the real server.
# The server refuses requests with 503 when it is very late to its own timers (see src/http/performance.ts).
# That guard is right for a live server, but a test run on a busy PC (many test files at once, password hashing)
# can trip it and fail a test that has nothing to do with it. So the guard is off while testing.
# The guard has its own tests (tests/perf.test.mjs) that give their limits directly, so they are not affected.
MAX_EVENT_LOOP_DELAY_MS=0
MAX_HEAP_MB=0

'@
$newFiles['tests\test.env'] = Norm $t

# ---- 1. check everything first (nothing is written yet) ----
$files = [ordered]@{}   # path -> @{ text; crlf }
$work = @{}
$problems = @()
$todo = 0
foreach ($e in $edits) {
    $full = Join-Path $api $e.Path
    if (-not (Test-Path -LiteralPath $full)) { $problems += ('missing file: ' + $e.Path); continue }
    if (-not $files.Contains($e.Path)) { $files[$e.Path] = Read-File $full; $work[$e.Path] = $files[$e.Path].text }
    $t = $work[$e.Path]
    if ($t.Contains($e.New)) { continue }
    $c = Count-Of $t $e.Old
    if ($c -ne 1) { $problems += ($e.Path + ': the text to change was found ' + $c + ' times (expected 1): ' + $e.Old.Split("`n")[0].Trim()); continue }
    $work[$e.Path] = $t.Replace($e.Old, $e.New)
    $todo++
}
foreach ($p in $newFiles.Keys) {
    $full = Join-Path $api $p
    if ((Test-Path -LiteralPath $full) -and ((Read-File $full).text.TrimEnd("`n") -ne $newFiles[$p].TrimEnd("`n"))) { $problems += ($p + ' already exists with different content') }
}
if ($problems.Count -gt 0) {
    Write-Host 'NOTHING was changed. Problems:' -ForegroundColor Red
    $problems | ForEach-Object { Write-Host ('  - ' + $_) -ForegroundColor Red }
    Write-Host 'The files look different from what this script expects (pull the latest first, or send me the file).' -ForegroundColor Yellow
    exit 1
}

# ---- 2. git is the backup: stop when these files have uncommitted edits (only if something is left to change) ----
$missingNew = @($newFiles.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $api $_)) })
$nothingLeft = ($todo -eq 0 -and $missingNew.Count -eq 0)
if (-not $nothingLeft -and -not $Force) {
    $gitRoot = $null
    try { $gitRoot = (& git -C $api rev-parse --show-toplevel 2>$null) } catch { }
    if ($gitRoot) {
        $specs = @($files.Keys | ForEach-Object { $_ -replace '\\', '/' })
        $dirty = @(& git -C $api status --porcelain -- @specs 2>$null)
        if ($dirty.Count -gt 0) {
            Write-Host 'These files have uncommitted edits. Commit or stash them first (git is the backup), or use -Force:' -ForegroundColor Yellow
            $dirty | ForEach-Object { Write-Host ('  ' + $_) }
            exit 1
        }
    }
}

# ---- 3. write ----
if ($nothingLeft) {
    Write-Host 'Already applied. Nothing to do.' -ForegroundColor DarkGray
} else {
    foreach ($p in $files.Keys) {
        if ($work[$p] -ne $files[$p].text) {
            Write-File (Join-Path $api $p) $work[$p] $files[$p].crlf
            Write-Host ('  edited   ' + $p) -ForegroundColor Green
        } else { Write-Host ('  skipped  ' + $p + ' (already done)') -ForegroundColor DarkGray }
    }
    foreach ($p in $newFiles.Keys) {
        $full = Join-Path $api $p
        if (Test-Path -LiteralPath $full) { Write-Host ('  skipped  ' + $p + ' (already there)') -ForegroundColor DarkGray; continue }
        $dir = Split-Path -Parent $full
        if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
        Write-File $full $newFiles[$p] $false
        Write-Host ('  created  ' + $p) -ForegroundColor Green
    }
}

# ---- 4. prove it works ----
if ($SkipTests) { Write-Host 'Tests skipped (-SkipTests).' -ForegroundColor Yellow; exit 0 }
Push-Location $api
try {
    if (-not (Test-Path -LiteralPath 'node_modules')) { Write-Host 'Installing packages (npm install) ...' -ForegroundColor Cyan; & npm install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm install failed' } }
    Write-Host 'npm run typecheck ...' -ForegroundColor Cyan
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'typecheck failed' }
    Write-Host 'npm test ...' -ForegroundColor Cyan
    & npm test
    if ($LASTEXITCODE -ne 0) { throw 'tests failed' }
} catch {
    Write-Host ('FAILED: ' + $_) -ForegroundColor Red
    Write-Host 'To undo everything:' -ForegroundColor Yellow
    Write-Host '  git restore Backend/saleproof-api/package.json' -ForegroundColor Yellow
    Write-Host '  Remove-Item Backend\saleproof-api\tests\test.env' -ForegroundColor Yellow
    exit 1
} finally { Pop-Location }
Write-Host ''
Write-Host 'Done. Typecheck and all tests passed.' -ForegroundColor Green
Write-Host 'Run npm test again if you like: it should now be steady on a busy PC.' -ForegroundColor Green