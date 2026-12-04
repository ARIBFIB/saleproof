# change38.ps1 - Finish Module 4: the real database tests failed only in their cleanup
# Reason (from your output): the Atlas user is not allowed to run dropDatabase. All 12 real tests themselves passed.
#   - the 4 real database test files now clean up by dropping their collections (allowed for read/write users)
#   - runs the real database tests again (temporary databases; the API keeps running, no server is touched)
#   - PROGRESS.md is marked Done ONLY if they pass
# Run from saleproof-admin:  powershell -ExecutionPolicy Bypass -File .\change38.ps1

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$api = Join-Path (Split-Path -Parent (Split-Path -Parent $here)) 'Backend\saleproof-api'
if (-not (Test-Path -LiteralPath (Join-Path $api 'src\data\routes.ts'))) { Write-Host "change36 is not applied yet (src\data\routes.ts is missing). Run change36.ps1 first." -ForegroundColor Red; exit 1 }
if (-not (Test-Path -LiteralPath (Join-Path $api '.env'))) { Write-Host "No .env in the backend folder, so the real database test cannot run. Nothing changed." -ForegroundColor Red; exit 1 }

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Text($p) { return [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }
function Write-Text($p, $t) { [IO.File]::WriteAllText($p, $t.Replace("`r`n", "`n"), $utf8) }
function Count-Of($text, $part) { return ($text.Split([string[]]@($part), [StringSplitOptions]::None).Length - 1) }

$old = (@'
await mongoose.connection.dropDatabase();
'@).Replace("`r`n", "`n")
$new = (@'
for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
'@).Replace("`r`n", "`n")
$testFiles = @('tests\db-data.test.mjs', 'tests\db-shops.test.mjs', 'tests\db-site.test.mjs', 'tests\db.test.mjs')
$progress = @()
$progress += ,@(@'
| 4 | Data Manager (datasets, assignment to shops) | Todo | |
'@, @'
| 4 | Data Manager API: list (page, search, format / status filter, sort, counts), upload as draft, edit draft, remove, shop assignment checked, waiting list and publish / discard in Publish Center | Done | change36 - change38 |
'@)
$progress += ,@(@'
- Publishing works now for Content and Theme. Other modules (features, components, downloads, data sets) join the same publish list when their module is built.
'@, @'
- Publishing works now for Content, Theme and Data sets. Other modules (features, components, downloads) join the same publish list when their module is built.
'@)
$progress += ,@(@'
- Shops keep a datasetId (which data set a shop shows). It is not checked against real data sets until module 4.
'@, @'
- Shops keep a datasetId (which data set a shop shows). It must be a real data set. A data set that a shop shows cannot be removed, and Publish Center discard keeps such drafts.
- Data sets: published data is locked (no edit). Changing live data comes with versions and rollback in module 7. Records are kept as one JSON text per data set (up to 2000 records, request up to 2 MB).
- Real database tests clean up by dropping their collections (the Atlas user may not drop a database). Old empty test databases named saleproof_test_xxxx can be deleted by hand in Atlas.
'@)
$progress = @($progress | ForEach-Object { ,@($_[0].Replace("`r`n", "`n"), $_[1].Replace("`r`n", "`n")) })

# ---------- 1. check, backup, fix ----------
$todo = @()
foreach ($f in $testFiles) {
    $p = Join-Path $api $f
    if (-not (Test-Path -LiteralPath $p)) { Write-Host "Not found: $p. Nothing changed." -ForegroundColor Red; exit 1 }
    $t = Read-Text $p
    if ($t.Contains('dropCollection(c.name)')) { continue }
    if ((Count-Of $t $old) -ne 1) { Write-Host "Expected text not found once in $f. Nothing changed." -ForegroundColor Red; exit 1 }
    $todo += $f
}
if ($todo.Count -gt 0) {
    $bak = Join-Path $api ('_backup\change38-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
    New-Item -ItemType Directory -Force -Path (Join-Path $bak 'tests') | Out-Null
    foreach ($f in $todo) { Copy-Item -LiteralPath (Join-Path $api $f) -Destination (Join-Path $bak $f) }
    foreach ($f in $todo) { Write-Text (Join-Path $api $f) ((Read-Text (Join-Path $api $f)).Replace($old, $new)) }
    Write-Host ("Cleanup fixed in " + $todo.Count + " test files.") -ForegroundColor Green
} else { Write-Host "Test cleanup already fixed." }

# ---------- 2. real database tests ----------
$start = (Get-Location).Path
Set-Location -LiteralPath $api
$ok = $false
try {
    Write-Host "`nReal database tests (temporary databases, emptied at the end). The API keeps running." -ForegroundColor Cyan
    $env:RUN_DB_TEST = '1'
    & node --env-file=.env --test --test-force-exit --test-timeout=120000 "tests/db*.test.mjs"
    $ok = ($LASTEXITCODE -eq 0)
} finally {
    Remove-Item Env:\RUN_DB_TEST -ErrorAction SilentlyContinue
    Set-Location -LiteralPath $start
}

# ---------- 3. progress report (only if the tests passed) ----------
if (-not $ok) {
    Write-Host "`nThe database tests did not pass. Module 4 is NOT marked Done. Copy the red lines above and send them to me." -ForegroundColor Red
    exit 1
}
$prog = Read-Text (Join-Path $api 'PROGRESS.md')
$weak = '| Done (unit tests; real database test not run) | change36 |'
if ($prog.Contains($weak)) { Write-Text (Join-Path $api 'PROGRESS.md') $prog.Replace($weak, '| Done | change36 - change38 |') }
elseif ($prog.Contains('change36')) { Write-Host "PROGRESS.md already shows Module 4." }
else {
    foreach ($pt in $progress) {
        if ((Count-Of $prog $pt[0]) -ne 1) { Write-Host ("PROGRESS.md line not found: " + $pt[0].Substring(0, 40)) -ForegroundColor Yellow }
        $prog = $prog.Replace($pt[0], $pt[1])
    }
    Write-Text (Join-Path $api 'PROGRESS.md') $prog
}
Write-Host "`nModule 4 (Data Manager API) is verified on the real database and marked Done." -ForegroundColor Green
Write-Host "Old empty test databases named saleproof_test_xxxx from earlier runs can be deleted by hand in Atlas (Browse Collections)." -ForegroundColor DarkGray