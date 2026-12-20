# change4.ps1 - Step 4: more developer tools (only the ones this repo really needs)
#
# Adds at the repo root (Code2):
#   syncpack          npm run deps:sync       shows when the 3 apps (and saleproof-nest) use different versions of the same package
#                     npm run deps:sync:fix   writes the matching versions into package.json (then run npm install in each app)
#   dependency-cruiser npm run deps:graph     finds files that import each other in a loop (error) and files nothing imports (warning)
#   Node's own coverage  npm run test:coverage  coverage table for the API tests (no extra package)
#
# Packages from your list that are NOT added, and why:
#   Biome (we use ESLint + Prettier already), Nx / Turbo / manypkg (need npm workspaces; the apps are separate projects),
#   @swc/core (Next.js has its own), tsx (Node 22 runs the API's .ts files itself), @typescript/native-preview (not stable),
#   size-limit / bundlesize (bundlesize is abandoned), publint / attw (for published npm libraries, these are apps),
#   madge (does not install next to TypeScript 6; dependency-cruiser does the same job), c8 (has a security advisory; Node has coverage built in),
#   "arethetypeswrong" (no such package; the real one is @arethetypeswrong/cli, for published libraries only),
#   effect, neverthrow, remeda, radash, temporal-polyfill, ulid, superjson, typebox, ajv (code libraries: nothing in this code needs them,
#   Fastify already includes Ajv, MongoDB gives the ids. Adding them unused only makes installs bigger.)
#
# Needs change1.ps1 (root package.json). No backup files. Safe to run twice.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change4.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Test-Root([string]$d) {
    return ($d -and (Test-Path -LiteralPath (Join-Path $d 'Backend\saleproof-api\package.json')) -and (Test-Path -LiteralPath (Join-Path $d 'Frontend\saleproof-client\package.json')))
}
$root = $null
foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $root) {
        if (Test-Root $d) { $root = $d }
        elseif (Test-Root (Join-Path $d 'saleproof')) { $root = Join-Path $d 'saleproof' }
        $d = Split-Path -Parent $d
    }
}
if (-not $root) { Write-Host 'Could not find the repo (Backend\saleproof-api + Frontend\saleproof-client). Put this script in the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Repo: ' + $root) -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath (Join-Path $root 'package.json'))) { throw 'No package.json in the repo root. Run change1.ps1 first. NOTHING was changed.' }

function Write-Text([string]$path, [string]$text) {
    $text = $text.Replace("`r`n", "`n")
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Put-Once([string]$name, [string]$text) {
    $p = Join-Path $root $name
    if (Test-Path -LiteralPath $p) { Write-Host ('  ' + $name + ' already exists (kept)'); return }
    Write-Text $p ($text.TrimEnd("`n") + "`n")
    Write-Host ('  ' + $name + ' written')
}

Put-Once '.syncpackrc.json' @'
{
  "source": ["package.json", "Backend/*/package.json", "Frontend/*/package.json"],
  "versionGroups": [
    {
      "label": "Root tools use their own TypeScript and Node types (typescript-eslint is not ready for TypeScript 7 yet)",
      "packages": ["saleproof-tools"],
      "dependencies": ["typescript", "@types/node"],
      "isIgnored": true
    }
  ]
}
'@
Put-Once '.dependency-cruiser.cjs' @'
/** Import rules for the three apps. Run: npm run deps:graph */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Two files that import each other (directly or through others) are hard to change and can break at start-up.",
      from: {},
      to: { circular: true, viaOnly: { dependencyTypesNot: ["type-only"] } },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment: "A file nothing imports. It may be dead code, or an entry file the tool does not know about.",
      from: {
        orphan: true,
        pathNot: [
          "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts|json)$",
          "\\.d\\.ts$",
          "(^|/)tsconfig\\.json$",
          "(^|/)(next|eslint|commitlint|lint-staged)\\.config\\.(js|mjs|ts)$",
          "/(app|pages)/.*\\b(page|layout|loading|error|global-error|not-found|route)\\.tsx?$",
          "/(tests?|scripts)/",
          "/src/(server|create-owner|main)\\.ts$",
        ],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(node_modules|\\.next|_backup|dist|build)(/|$)" },
    tsPreCompilationDeps: "specify",
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};
'@

Push-Location $root
try {
    Write-Host ''
    Write-Host 'Installing tools (npm install) ...' -ForegroundColor Cyan
    & npm install --save-dev syncpack dependency-cruiser
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed (see the message above).' }

    $pkg = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
    $have = @{}
    if ($pkg.scripts) { foreach ($n in $pkg.scripts.PSObject.Properties.Name) { $have[$n] = $true } }

    $dc = 'depcruise --config .dependency-cruiser.cjs'
    $scripts = [ordered]@{
        'deps:sync'     = 'syncpack lint'
        'deps:sync:fix' = 'syncpack fix'
        'deps:graph'    = ($dc + ' --ts-config Backend/saleproof-api/tsconfig.json Backend/saleproof-api/src && ' + $dc + ' --ts-config Frontend/saleproof-admin/tsconfig.json Frontend/saleproof-admin/src && ' + $dc + ' --ts-config Frontend/saleproof-client/tsconfig.json Frontend/saleproof-client/src')
        'test:coverage' = 'npm --prefix Backend/saleproof-api test -- --experimental-test-coverage --test-reporter=spec'
    }
    foreach ($k in $scripts.Keys) {
        if ($have.ContainsKey($k)) { Write-Host ('  script ' + $k + ' already exists (kept)'); continue }
        & npm pkg set ('scripts.' + $k + '=' + $scripts[$k])
        if ($LASTEXITCODE -ne 0) { throw ('Could not add the script ' + $k) }
        Write-Host ('  script ' + $k + ' added')
    }
} finally {
    Pop-Location
}

Write-Host ''
Write-Host 'Done.' -ForegroundColor Green
Write-Host 'npm run deps:sync       (versions of the same package across the apps; it lists a few small differences between saleproof-api and saleproof-nest)'
Write-Host 'npm run deps:graph      (import loops = error, files nothing imports = warning)'
Write-Host 'npm run test:coverage   (API tests with a coverage table; needs npm install inside Backend\saleproof-api first)'