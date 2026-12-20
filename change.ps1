# change7.ps1 - Lint clean-up (21 warnings -> 9), quiet ESLint start-up message, small dependency floor bumps
#
# 1. eslint.config.mjs   : turn off @next/next/no-html-link-for-pages (both apps use the App Router, there is no pages folder).
#                          This removes the "Pages directory cannot be found" message printed on every `npm run lint`.
# 2. Small code fixes (behaviour does not change):
#      api  files\diskStorage.ts      remove unused import "Readable"
#      api  tests\helpers\dataMemory  unused "rows" renamed "_rows" (it is dropped on purpose)
#      api  files\id.ts               "let name: string;" (the first value was never used); control-character regex marked as intentional
#      api  server.ts / nest main.ts  marked: the error "cause" is left out ON PURPOSE (it can contain the database connection string)
#      admin lib\previewHtml.ts       compile error now keeps its cause (safe, helps debugging)
#      admin lib\datasets.ts, client lib\format.ts   "let s: string;" (first value never used)
#      admin lib\componentParser.ts, components\DataManager.tsx   unnecessary regex escapes removed (same pattern)
# 3. admin + client package.json: next ^16.5.0 -> ^16.5.3, @types/react ^19.3.3 -> ^19.3.4 (then npm install to refresh the lock files)
# 4. Checks: lint, typecheck, test.
#
# Left alone on purpose (they need a decision, not a mechanical fix): 2 React Hook dependency warnings
#   (ComponentPreview.tsx, Header.tsx), 4 <img> warnings, 3 "value never used" warnings in datasets.ts / DownloadsManager.tsx.
#
# Tested before sending: lint 0 errors, typecheck, api / admin / client tests, next build.
# No backups are created (use git). Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run (from the Code2 folder):  powershell -ExecutionPolicy Bypass -File .\change7.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find Code2 root ----
$root = $null
foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $root) {
        if ((Test-Path -LiteralPath (Join-Path $d 'package.json')) -and (Test-Path -LiteralPath (Join-Path $d 'Frontend\saleproof-admin\package.json'))) { $root = $d }
        $d = Split-Path -Parent $d
    }
}
if (-not $root) { Write-Host 'Could not find Code2 root. Run this inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Root: ' + $root) -ForegroundColor Cyan

function Lit([string]$s) { return [regex]::Escape($s) }

# file, "done" marker (text that is there once the edit is applied), regex, replacement, optional?
$edits = @(
    @{ f = 'eslint.config.mjs'; done = 'no-html-link-for-pages'
       rx = '(\r?\n)([ \t]*)(\.\.\.Object\.fromEntries\(Object\.keys\(nextPlugin\.configs\.recommended\.rules\)\.map\(\(name\) => \[name, "warn"\]\)\),)'
       to = '${1}${2}${3}${1}${2}"@next/next/no-html-link-for-pages": "off",' },
    @{ f = 'Backend\saleproof-api\src\files\diskStorage.ts'; done = 'import { Transform } from "node:stream";'
       rx = (Lit 'import { Transform, type Readable } from "node:stream";'); to = 'import { Transform } from "node:stream";' },
    @{ f = 'Backend\saleproof-api\tests\helpers\dataMemory.mjs'; done = 'rows: _rows'
       rx = (Lit 'const { rows, ...r } = d;'); to = 'const { rows: _rows, ...r } = d;' },
    @{ f = 'Backend\saleproof-api\src\files\id.ts'; done = 'let name: string;'
       rx = (Lit 'let name = raw;'); to = 'let name: string;' },
    @{ f = 'Backend\saleproof-api\src\files\id.ts'; done = 'eslint-disable-line no-control-regex'
       rx = '(?m)^(const CONTROL = .*;)(\r?)$'; to = '${1} // eslint-disable-line no-control-regex -- exactly what is removed here${2}' },
    @{ f = 'Backend\saleproof-api\src\server.ts'; done = 'eslint-disable-next-line preserve-caught-error'
       rx = '(?m)^([ \t]*)// Only the message: the connection string \(with password\) is never printed\.(\r?\n)'
       to = '${0}${1}// eslint-disable-next-line preserve-caught-error -- the cause is left out on purpose (it can hold connection details)${2}' },
    @{ f = 'Backend\saleproof-nest\src\main.ts'; done = 'eslint-disable-next-line preserve-caught-error'
       rx = '(?m)^([ \t]*)// Only the message: the connection string \(with password\) is never printed\.(\r?\n)'
       to = '${0}${1}// eslint-disable-next-line preserve-caught-error -- the cause is left out on purpose (it can hold connection details)${2}' },
    @{ f = 'Frontend\saleproof-admin\src\lib\previewHtml.ts'; done = '{ cause: e }'
       rx = '(throw new Error\("Compile error \(" \+ name \+ "\): " \+ \(e instanceof Error \? e\.message : String\(e\)\))\)'; to = '${1}, { cause: e })' },
    @{ f = 'Frontend\saleproof-admin\src\lib\datasets.ts'; done = 'let s: string;'
       rx = (Lit 'let s = "";'); to = 'let s: string;' },
    @{ f = 'Frontend\saleproof-client\src\lib\format.ts'; done = 'let s: string;'
       rx = (Lit 'let s = "";'); to = 'let s: string;' },
    @{ f = 'Frontend\saleproof-admin\src\lib\componentParser.ts'; done = '[A-Za-z0-9_\-./[\]()@]'
       rx = (Lit '[A-Za-z0-9_\-.\/\[\]()@]'); to = '[A-Za-z0-9_\-./[\]()@]' },
    @{ f = 'Frontend\saleproof-admin\src\components\DataManager.tsx'; done = '[\s\uFEFF]*[[{]'
       rx = (Lit '[\s\uFEFF]*[\[{]'); to = '[\s\uFEFF]*[[{]' },
    @{ f = 'Frontend\saleproof-admin\package.json'; done = '"next": "^16.5.3"'; optional = $true
       rx = (Lit '"next": "^16.5.0"'); to = '"next": "^16.5.3"' },
    @{ f = 'Frontend\saleproof-admin\package.json'; done = '"@types/react": "^19.3.4"'; optional = $true
       rx = (Lit '"@types/react": "^19.3.3"'); to = '"@types/react": "^19.3.4"' },
    @{ f = 'Frontend\saleproof-client\package.json'; done = '"next": "^16.5.3"'; optional = $true
       rx = (Lit '"next": "^16.5.0"'); to = '"next": "^16.5.3"' },
    @{ f = 'Frontend\saleproof-client\package.json'; done = '"@types/react": "^19.3.4"'; optional = $true
       rx = (Lit '"@types/react": "^19.3.3"'); to = '"@types/react": "^19.3.4"' }
)

# ---- preflight: work out every new text in memory, change nothing yet ----
$texts = @{}      # path -> current (new) text
$changed = @{}    # path -> $true
foreach ($e in $edits) {
    $path = Join-Path $root $e.f
    if (-not (Test-Path -LiteralPath $path)) { Write-Host ('Missing file: ' + $e.f + '. Nothing changed.') -ForegroundColor Red; exit 1 }
    if (-not $texts.ContainsKey($path)) { $texts[$path] = [IO.File]::ReadAllText($path) }
    $t = $texts[$path]
    if ($t.Contains($e.done)) { continue }
    $n = [regex]::Matches($t, $e.rx).Count
    if ($n -eq 0 -and $e.optional) { continue }
    if ($n -ne 1) { Write-Host ('Not as expected in ' + $e.f + ' (looking for: ' + $e.rx.Substring(0, [Math]::Min(60, $e.rx.Length)) + '). Nothing changed.') -ForegroundColor Red; exit 1 }
    $texts[$path] = [regex]::Replace($t, $e.rx, $e.to, 'None')
    $changed[$path] = $true
    $e['applied'] = $true
}

# ---- apply ----
foreach ($path in $changed.Keys) { [IO.File]::WriteAllText($path, $texts[$path], $utf8) }
foreach ($e in $edits) { if ($e['applied']) { Write-Host ('  changed: ' + $e.f) -ForegroundColor Green } }
if ($changed.Count -eq 0) { Write-Host '  nothing to change (already applied)' -ForegroundColor DarkGray }

# ---- refresh lock files if package.json of an app changed ----
foreach ($a in @('Frontend\saleproof-admin', 'Frontend\saleproof-client')) {
    $pj = Join-Path $root ($a + '\package.json')
    if ($changed.ContainsKey($pj)) {
        Write-Host ('npm install in ' + $a) -ForegroundColor Cyan
        Push-Location (Join-Path $root $a)
        try {
            & npm install --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { Write-Host ('npm install failed in ' + $a + ' (package.json is already updated)') -ForegroundColor Yellow }
        } finally { Pop-Location }
    }
}

# ---- verify ----
Push-Location $root
try {
    Write-Host 'Check: npm run lint (warnings are fine, errors are not)' -ForegroundColor Cyan
    & npm run lint
    Write-Host 'Check: npm run typecheck' -ForegroundColor Cyan
    & npm run typecheck
    Write-Host 'Check: npm test' -ForegroundColor Cyan
    & npm test
} finally { Pop-Location }

Write-Host 'Done. change7 applied.' -ForegroundColor Green