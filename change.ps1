# change6.ps1 - Project improvements: clean test runs, Node version, real React Hooks / Next.js lint rules
#
# 1. Frontend\saleproof-admin and Frontend\saleproof-client  package.json
#      + "type": "module"            (removes the MODULE_TYPELESS_PACKAGE_JSON warning printed before every test file, faster tests)
#      + "engines": node >=22.18.0   (the tests load .ts files directly, which needs Node 22.18 or newer; same as the backends)
# 2. Root eslint.config.mjs
#      The two Next.js apps used empty "do-nothing" rules for react-hooks and @next/next.
#      Now the real plugins (eslint-plugin-react-hooks, @next/eslint-plugin-next) are installed and used,
#      all as warnings, so nothing blocks a commit. They find real problems (missing hook dependencies, <img> use).
# 3. Checks: lint, typecheck, test.
#
# Tested before sending: admin and client typecheck, tests (no warnings) and `next build` all work with "type": "module".
# No backups are created (use git). Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run (from the Code2 folder):  powershell -ExecutionPolicy Bypass -File .\change6.ps1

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

$apps = @('Frontend\saleproof-admin', 'Frontend\saleproof-client')
$eslintPath = Join-Path $root 'eslint.config.mjs'
if (-not (Test-Path -LiteralPath $eslintPath)) { Write-Host 'eslint.config.mjs not found. Nothing changed.' -ForegroundColor Red; exit 1 }

# ---- preflight: check everything before changing anything ----
$pkgState = @{}
foreach ($a in $apps) {
    $p = Join-Path $root ($a + '\package.json')
    if (-not (Test-Path -LiteralPath $p)) { Write-Host ('Missing: ' + $p) -ForegroundColor Red; exit 1 }
    $t = [IO.File]::ReadAllText($p)
    if ($t.Contains('"type":')) { $pkgState[$a] = 'done' }
    elseif ([regex]::IsMatch($t, '"private":\s*true,')) { $pkgState[$a] = 'todo' }
    else { Write-Host ($a + '\package.json does not look as expected ("private": true, not found). Nothing changed.') -ForegroundColor Red; exit 1 }
}

$eslintRaw = [IO.File]::ReadAllText($eslintPath)
$eslintCrlf = $eslintRaw.Contains("`r`n")
$eslint = $eslintRaw.Replace("`r`n", "`n")
$rxBlock = New-Object System.Text.RegularExpressions.Regex('  \{\s*// The Next\.js apps have comments.*?\n  \},\n', [System.Text.RegularExpressions.RegexOptions]::Singleline)
$eslintTodo = $true
if ($eslint.Contains('eslint-plugin-react-hooks')) {
    $eslintTodo = $false
} elseif ($rxBlock.Matches($eslint).Count -ne 1 -or -not $eslint.Contains('import tseslint from "typescript-eslint";')) {
    Write-Host 'eslint.config.mjs does not look as expected (the empty react-hooks / @next/next rules block was not found once). Nothing changed.' -ForegroundColor Red; exit 1
}

# ---- 1. admin + client package.json ----
foreach ($a in $apps) {
    if ($pkgState[$a] -eq 'done') { Write-Host ('  already has "type": ' + $a) -ForegroundColor DarkGray; continue }
    $p = Join-Path $root ($a + '\package.json')
    $t = [IO.File]::ReadAllText($p)
    $nl = if ($t.Contains("`r`n")) { "`r`n" } else { "`n" }
    $rx = New-Object System.Text.RegularExpressions.Regex('("private":\s*true,)(\r?\n)([ \t]*)')
    $ev = {
        param($m)
        $i = $m.Groups[3].Value
        $m.Groups[1].Value + $nl + $i + '"type": "module",' + $nl + $i + '"engines": {' + $nl + $i + '  "node": ">=22.18.0"' + $nl + $i + '},' + $nl + $i
    }
    $t = $rx.Replace($t, $ev, 1)
    [IO.File]::WriteAllText($p, $t, $utf8)
    Write-Host ('  ' + $a + ': added "type": "module" and engines') -ForegroundColor Green
}

# ---- 2. install real lint plugins, then switch the config ----
if ($eslintTodo) {
    Write-Host 'npm install -D eslint-plugin-react-hooks @next/eslint-plugin-next (root)' -ForegroundColor Cyan
    Push-Location $root
    try {
        & npm install -D 'eslint-plugin-react-hooks' '@next/eslint-plugin-next' --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { Write-Host 'npm install failed. eslint.config.mjs was not changed; fix the error and run again.' -ForegroundColor Red; exit 1 }
    } finally { Pop-Location }

    $newBlock = @'
  {
    // Real React Hooks and Next.js rules for the two Next.js apps. Everything is a warning so old code does not block a commit.
    files: ["Frontend/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "@next/next": nextPlugin },
    rules: {
      "react-hooks/rules-of-hooks": "warn",
      "react-hooks/exhaustive-deps": "warn",
      ...Object.fromEntries(Object.keys(nextPlugin.configs.recommended.rules).map((name) => [name, "warn"])),
    },
  },

'@
    $newBlock = $newBlock.Replace("`r`n", "`n")

    $eslint = $rxBlock.Replace($eslint, { param($m) $newBlock }, 1)
    $eslint = [regex]::Replace($eslint, '(?m)^const noopRule = .*\n\n?', '', 1)
    $eslint = $eslint.Replace('import tseslint from "typescript-eslint";', 'import tseslint from "typescript-eslint";' + "`n" + 'import reactHooks from "eslint-plugin-react-hooks";' + "`n" + 'import nextPlugin from "@next/eslint-plugin-next";')
    if ($eslintCrlf) { $eslint = $eslint.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($eslintPath, $eslint, $utf8)
    Write-Host '  eslint.config.mjs now uses the real plugins' -ForegroundColor Green
} else {
    Write-Host '  eslint.config.mjs already uses the real plugins' -ForegroundColor DarkGray
}

# ---- 3. verify ----
Push-Location $root
try {
    Write-Host 'Check: npm run lint (warnings are fine, errors are not)' -ForegroundColor Cyan
    & npm run lint
    Write-Host 'Check: npm run typecheck' -ForegroundColor Cyan
    & npm run typecheck
    Write-Host 'Check: npm test' -ForegroundColor Cyan
    & npm test
} finally { Pop-Location }

Write-Host 'Done. change6 applied.' -ForegroundColor Green