# change4.ps1 - GitHub Actions CI (.github\workflows\ci.yml)
#
# On every push to main / master and on every pull request it will:
#   npm ci (root + api + nest + admin + client), then run
#   deps:sync, lint, typecheck, test (all 4 apps), deps:graph, secrets, dup
# Node 24, npm cache, old runs of the same branch are cancelled.
#
# Not included on purpose: format:check (many files are not Prettier-formatted yet, it would fail),
#   database tests (need a real MongoDB), next build (can come later as a separate job).
# Note: CI only sees what you push. Commit and push change1 - change4 (with the package-lock.json files).
#
# Only creates one file. No backups. If ci.yml already exists it is NOT touched.
# Run (from the Code2 folder):  powershell -ExecutionPolicy Bypass -File .\change4.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find Code2 root ----
$root = $null
foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $root) {
        if ((Test-Path -LiteralPath (Join-Path $d 'package.json')) -and (Test-Path -LiteralPath (Join-Path $d 'Backend\saleproof-api\package.json'))) { $root = $d }
        $d = Split-Path -Parent $d
    }
}
if (-not $root) { Write-Host 'Could not find Code2 root. Run this inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Root: ' + $root) -ForegroundColor Cyan

# ---- check the npm scripts the workflow calls exist ----
$pkg = [IO.File]::ReadAllText((Join-Path $root 'package.json'))
foreach ($s in @('deps:sync', 'lint', 'typecheck', 'test', 'deps:graph', 'secrets', 'dup')) {
    if (-not $pkg.Contains('"' + $s + '":')) { Write-Host ('Root package.json has no "' + $s + '" script (run change1 - change3 first). Nothing changed.') -ForegroundColor Red; exit 1 }
}

$dir  = Join-Path $root '.github\workflows'
$file = Join-Path $dir 'ci.yml'
if (Test-Path -LiteralPath $file) { Write-Host 'ci.yml already exists, left as it is.' -ForegroundColor DarkGray; exit 0 }

$yaml = @'
name: CI

on:
  push:
    branches: [main, master]
  pull_request:

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

env:
  HUSKY: "0"

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v5

      - uses: actions/setup-node@v5
        with:
          node-version: 24
          cache: npm
          cache-dependency-path: |
            package-lock.json
            Backend/saleproof-api/package-lock.json
            Backend/saleproof-nest/package-lock.json
            Frontend/saleproof-admin/package-lock.json
            Frontend/saleproof-client/package-lock.json

      - name: Install (root + 4 apps)
        run: |
          for dir in . Backend/saleproof-api Backend/saleproof-nest Frontend/saleproof-admin Frontend/saleproof-client; do
            echo "::group::npm ci in $dir"
            npm ci --no-audit --no-fund --prefix "$dir"
            echo "::endgroup::"
          done

      - name: Dependency versions match
        run: npm run deps:sync

      - name: Lint
        run: npm run lint

      - name: Typecheck
        run: npm run typecheck

      - name: Tests
        run: npm test

      - name: Dependency rules
        run: npm run deps:graph

      - name: Secrets scan
        run: npm run secrets

      - name: Duplicate code
        run: npm run dup
'@

New-Item -ItemType Directory -Force -Path $dir | Out-Null
[IO.File]::WriteAllText($file, $yaml.Replace("`r`n", "`n"), $utf8)
Write-Host 'Created .github\workflows\ci.yml' -ForegroundColor Green
Write-Host 'Done. change4 applied. Commit and push to see it run on GitHub (Actions tab).' -ForegroundColor Green