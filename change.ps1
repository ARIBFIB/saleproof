# change1.ps1 - Step 1: client reads shops from the API + code quality tools for the whole repo
#
# Part A  Frontend\saleproof-client
#   - New src\lib\publicApi.ts: reads GET /public/shops/:sub and /public/shops/:sub/data from the API
#   - src\lib\data.ts: findShop() asks the API first when SALEPROOF_API_URL is set
#       API says 404 -> shop page is "not found" (paused / pending / unknown shops stay hidden)
#       API not reachable or error -> falls back to data\site-data.json, as before
#   - tests\publicApi.test.mjs (7 tests run with: npm test in saleproof-client)
#   - .env.example gets SALEPROOF_API_URL; .env.local is created (only if missing) pointing to http://localhost:4000
#
# Part B  repo root (Code2)  - Husky, lint-staged, Prettier, ESLint, Commitlint, npm-check-updates
#   - git commit  -> lint-staged (eslint --fix + prettier --write on staged files only) -> commit message check
#   - Messages like "feat: text" are accepted; push.ps1 style messages "file names (2026-12-20 19:50)" are accepted too
#   - ESLint problems are warnings, so old code never blocks a commit
#   - npm run format | lint | typecheck | test | check | deps:check   (from the Code2 folder)
#
# No backup files are made. Safe to run twice (files that already look right are skipped).
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change1.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find the repo root (the folder that has Backend\saleproof-api and Frontend\saleproof-client) ----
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
$client = Join-Path $root 'Frontend\saleproof-client'

function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    $text = $text.Replace("`r`n", "`n")
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    $dir = Split-Path -Parent $path
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

# =====================================================================
# Part A - client reads shops from the API
# =====================================================================
Write-Host ''
Write-Host 'Part A: client -> API' -ForegroundColor Cyan

$publicApi = @'
import type { Dataset, Layout, Row, Shop } from "@/lib/types";

// Reads one shop and its published data from the SaleProof API (GET /public/shops/:sub and /public/shops/:sub/data).
// The API only answers for LIVE shops and PUBLISHED data, so whatever it returns is safe to show.
//   found   - the shop is live (dataset is null when it has no published data yet)
//   missing - the API says there is no such live shop (404)
//   down    - the API could not be reached or gave an error; the caller may use another source

export type PublicShop = { shop: Shop; dataset: Dataset | null };
export type PublicResult = { state: "found"; found: PublicShop } | { state: "missing" } | { state: "down" };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const LAYOUTS: readonly string[] = ["cards", "store", "blog", "jobs", "contacts", "property", "menu", "events", "services", "courses", "gallery", "table"];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function toShop(body: unknown): Shop | null {
  const s = isObj(body) && isObj(body.shop) ? body.shop : null;
  if (!s || !str(s.id) || !str(s.sub)) return null;
  return { id: str(s.id), name: str(s.name), city: str(s.city), sub: str(s.sub), status: "live" };
}

export function toDataset(body: unknown, shopId: string): Dataset | null {
  const d = isObj(body) && isObj(body.dataset) ? body.dataset : null;
  // An unknown layout would break the page, so such a data set is treated as "not ready".
  if (!d || typeof d.layout !== "string" || !LAYOUTS.includes(d.layout) || !Array.isArray(d.rows)) return null;
  const map: Record<string, string> = {};
  if (isObj(d.map)) for (const [k, v] of Object.entries(d.map)) if (typeof v === "string") map[k] = v;
  return { id: "api-" + shopId, name: str(d.name), layout: d.layout as Layout, map, rows: d.rows.filter(isObj) as Row[], published: true };
}

export async function fetchPublicShop(base: string, sub: string, doFetch: Fetcher = fetch, timeoutMs = 4000): Promise<PublicResult> {
  if (!/^[A-Za-z0-9-]{3,30}$/.test(sub)) return { state: "missing" };
  const get = (path: string) =>
    doFetch(base + path, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), next: { revalidate: 30 } } as RequestInit);
  try {
    const name = encodeURIComponent(sub.toLowerCase());
    const r = await get("/public/shops/" + name);
    if (r.status === 404) return { state: "missing" };
    if (!r.ok) return { state: "down" };
    const body: unknown = await r.json();
    const shop = toShop(body);
    if (!shop) return { state: "down" };
    const hasData = isObj(body) && isObj(body.shop) && body.shop.hasData === true;
    if (!hasData) return { state: "found", found: { shop, dataset: null } };
    const dr = await get("/public/shops/" + name + "/data");
    if (dr.status === 404) return { state: "found", found: { shop, dataset: null } };
    if (!dr.ok) return { state: "down" };
    return { state: "found", found: { shop, dataset: toDataset(await dr.json(), shop.id) } };
  } catch {
    return { state: "down" };
  }
}
'@

$publicApiTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicShop, toDataset, toShop } from "../src/lib/publicApi.ts";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const shopBody = (hasData) => ({ shop: { id: "s1", name: "Ali Store", city: "Rawalpindi", sub: "ali", icon: "", hasData } });
const dataBody = (layout = "store") => ({ dataset: { name: "Items", layout, map: { title: "Name", bad: 5 }, records: 2, rows: [{ Name: "A" }, { Name: "B" }, "junk"] } });
const fake = (routes) => async (url) => {
  const hit = Object.entries(routes).find(([p]) => url.endsWith(p));
  if (!hit) throw new Error("unexpected " + url);
  const v = hit[1];
  if (v instanceof Error) throw v;
  return v;
};

test("live shop with published data", async () => {
  const f = fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json(dataBody()) });
  const r = await fetchPublicShop("http://api", "ALI", f);
  assert.equal(r.state, "found");
  assert.equal(r.found.shop.status, "live");
  assert.equal(r.found.shop.name, "Ali Store");
  assert.equal(r.found.dataset.layout, "store");
  assert.equal(r.found.dataset.rows.length, 2);
  assert.deepEqual(r.found.dataset.map, { title: "Name" });
});

test("live shop without data stays a shop with no data set", async () => {
  const noData = await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json(shopBody(false)) }));
  assert.equal(noData.found.dataset, null);
  const notPublished = await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json({ error: "x" }, 404) }));
  assert.equal(notPublished.state, "found");
  assert.equal(notPublished.found.dataset, null);
});

test("404 means missing, errors and network problems mean down", async () => {
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json({ error: "no" }, 404) }))).state, "missing");
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json({}, 500) }))).state, "down");
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": new Error("ECONNREFUSED") }))).state, "down");
  assert.equal((await fetchPublicShop("http://api", "ali", fake({ "/public/shops/ali": json(shopBody(true)), "/public/shops/ali/data": json({}, 503) }))).state, "down");
  assert.equal((await fetchPublicShop("http://api", "a/../b", fake({}))).state, "missing");
});

test("odd answers never crash the page", () => {
  assert.equal(toShop(null), null);
  assert.equal(toShop({ shop: { name: "x" } }), null);
  assert.equal(toDataset(dataBody("unknown-layout"), "s1"), null);
  assert.equal(toDataset({ dataset: { layout: "store", rows: "no" } }, "s1"), null);
});
'@

$dataPath = Join-Path $client 'src\lib\data.ts'
if (-not (Test-Path -LiteralPath $dataPath)) { throw 'src\lib\data.ts not found in saleproof-client.' }
$r = Read-Lf $dataPath
$t = $r.text
$importOld = 'import type { Dataset, Shop, SiteData } from "@/lib/types";' + "`n"
$headOld = 'export async function findShop(sub: string): Promise<Found | null> {' + "`n"
$headNew = @'
// Live shops and their published data come from the API when SALEPROOF_API_URL is set.
// A 404 from the API means there is no such live shop. If the API cannot be reached, the exported file is used instead.
const API = (process.env.SALEPROOF_API_URL ?? "").trim().replace(/\/+$/, "");

export const findShop = cache(async (sub: string): Promise<Found | null> => {
  if (API) {
    const r = await fetchPublicShop(API, sub);
    if (r.state === "found") return r.found;
    if (r.state === "missing") return null;
  }
  return findShopInFile(sub);
});

async function findShopInFile(sub: string): Promise<Found | null> {
'@
$headNew = $headNew + "`n"

$patchData = $true
if ($t.Contains('fetchPublicShop')) {
    $patchData = $false
    Write-Host '  data.ts already uses the API (skipped)'
} elseif ((Count-Of $t $importOld) -ne 1 -or (Count-Of $t $headOld) -ne 1) {
    throw 'data.ts does not look as expected, so NOTHING was changed. Send me the file.'
}

Write-Text (Join-Path $client 'src\lib\publicApi.ts') ($publicApi + "`n") $false
Write-Host '  src\lib\publicApi.ts written'
Write-Text (Join-Path $client 'tests\publicApi.test.mjs') ($publicApiTest + "`n") $false
Write-Host '  tests\publicApi.test.mjs written'

if ($patchData) {
    $t = $t.Replace($importOld, $importOld + 'import { fetchPublicShop } from "@/lib/publicApi";' + "`n")
    $t = $t.Replace($headOld, $headNew)
    Write-Text $dataPath $t $r.crlf
    Write-Host '  src\lib\data.ts patched'
}

$envExample = Join-Path $client '.env.example'
$envBlock = @'
# Address of the SaleProof API. When set, shop pages read live shops and published data from it.
# If the API cannot be reached, the pages fall back to data/site-data.json.
# SALEPROOF_API_URL=http://localhost:4000
'@
if (Test-Path -LiteralPath $envExample) {
    $e = Read-Lf $envExample
    if (-not $e.text.Contains('SALEPROOF_API_URL')) {
        Write-Text $envExample ($e.text.TrimEnd("`n") + "`n" + $envBlock + "`n") $e.crlf
        Write-Host '  .env.example updated'
    }
} else {
    Write-Text $envExample ($envBlock.TrimStart("`n") + "`n") $false
}
$envLocal = Join-Path $client '.env.local'
if (-not (Test-Path -LiteralPath $envLocal)) {
    Write-Text $envLocal ("SALEPROOF_API_URL=http://localhost:4000`n") $false
    Write-Host '  .env.local created (SALEPROOF_API_URL=http://localhost:4000)'
} elseif (-not ([IO.File]::ReadAllText($envLocal)).Contains('SALEPROOF_API_URL')) {
    Write-Host '  NOTE: add this line to Frontend\saleproof-client\.env.local :  SALEPROOF_API_URL=http://localhost:4000' -ForegroundColor Yellow
}

# =====================================================================
# Part B - code quality tools at the repo root
# =====================================================================
Write-Host ''
Write-Host 'Part B: code quality tools' -ForegroundColor Cyan

function Put-Once([string]$name, [string]$text) {
    $p = Join-Path $root $name
    if (Test-Path -LiteralPath $p) { Write-Host ('  ' + $name + ' already exists (kept)'); return }
    Write-Text $p ($text.TrimEnd("`n") + "`n") $false
    Write-Host ('  ' + $name + ' written')
}

$pkgPath = Join-Path $root 'package.json'
$pkgNew = $false
if (-not (Test-Path -LiteralPath $pkgPath)) {
    $pkg = @'
{
  "name": "saleproof-tools",
  "private": true,
  "version": "0.0.0",
  "description": "Repo-wide code quality tools (format, lint, commit checks). The apps keep their own package.json.",
  "scripts": {
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "typecheck": "npm --prefix Backend/saleproof-api run typecheck && npm --prefix Frontend/saleproof-admin run typecheck && npm --prefix Frontend/saleproof-client run typecheck",
    "test": "npm --prefix Backend/saleproof-api test && npm --prefix Frontend/saleproof-admin test && npm --prefix Frontend/saleproof-client test",
    "check": "npm run lint && npm run typecheck && npm test",
    "deps:check": "ncu --deep",
    "prepare": "husky"
  }
}
'@
    Write-Text $pkgPath ($pkg + "`n") $false
    $pkgNew = $true
    Write-Host '  package.json written'
} else {
    Write-Host '  package.json already exists (kept; scripts are not changed)'
}

Put-Once 'eslint.config.mjs' @'
import js from "@eslint/js";
import tseslint from "typescript-eslint";

const noopRule = { meta: { schema: [] }, create: () => ({}) };

// Starter rules for the whole repo. Problems show as warnings so old code does not block a commit;
// only real mistakes (such as a syntax error) stop it. Tighten the rules later, one at a time.
export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/uploads/**",
      "**/_backup/**",
      "**/next-env.d.ts",
      "Frontend/saleproof-client/data/**",
    ],
  },
  js.configs.recommended,
  {
    // The Next.js apps have comments like "eslint-disable-next-line @next/next/no-img-element". These empty rules
    // only make those names known to ESLint (the real Next.js and React Hooks plugins are not installed here).
    plugins: {
      "@next/next": { rules: { "no-img-element": noopRule } },
      "react-hooks": { rules: { "exhaustive-deps": noopRule, "rules-of-hooks": noopRule } },
    },
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-require-imports": "warn",
      "@typescript-eslint/ban-ts-comment": "warn",
      "no-empty": ["warn", { allowEmptyCatch: true }],
      "no-useless-escape": "warn",
      "no-control-regex": "warn",
      "prefer-const": "warn",
      "no-undef": "off",
      "no-useless-assignment": "warn",
      "preserve-caught-error": "warn",
    },
  },
);
'@
Put-Once 'commitlint.config.mjs' @'
// Commit messages follow "type: text" (feat, fix, docs, chore, refactor, test ...).
// push.ps1 writes "file names (yyyy-MM-dd HH:mm)" messages; those are allowed too.
export default {
  extends: ["@commitlint/config-conventional"],
  ignores: [(message) => /\(\d{4}-\d{2}-\d{2} \d{2}:\d{2}\)\s*$/.test(message.split("\n")[0] ?? "")],
};
'@
Put-Once 'lint-staged.config.mjs' @'
export default {
  "*.{js,mjs,cjs,jsx,ts,tsx}": ["eslint --fix --max-warnings=-1", "prettier --write"],
  "*.{json,md,yml,yaml,css}": ["prettier --write"],
};
'@
Put-Once '.prettierrc.json' @'
{
  "printWidth": 160,
  "semi": true,
  "singleQuote": false,
  "trailingComma": "all",
  "endOfLine": "auto"
}
'@
Put-Once '.prettierignore' @'
node_modules
.next
dist
build
coverage
uploads
_backup
package-lock.json
Frontend/saleproof-client/data
*.ps1
'@
Put-Once '.editorconfig' @'
root = true

[*]
charset = utf-8
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false
'@

# Git hooks (LF line endings, as sh needs)
Put-Once '.husky\pre-commit' 'npx --no -- lint-staged'
Put-Once '.husky\commit-msg' 'npx --no -- commitlint --edit "$1"'

# node_modules at the root must stay out of git
$gi = Join-Path $root '.gitignore'
if (Test-Path -LiteralPath $gi) {
    $g = Read-Lf $gi
    if (-not ($g.text -split "`n" | Where-Object { $_.Trim() -in @('node_modules', 'node_modules/') })) {
        Write-Text $gi ($g.text.TrimEnd("`n") + "`nnode_modules/`n") $g.crlf
        Write-Host '  .gitignore: node_modules/ added'
    }
}

# Install the tools
Write-Host ''
Write-Host 'Installing tools (npm install) ...' -ForegroundColor Cyan
Push-Location $root
try {
    $tools = @('husky', 'lint-staged', 'prettier', 'eslint', '@eslint/js', 'typescript-eslint', 'typescript', '@commitlint/cli', '@commitlint/config-conventional', 'npm-check-updates')
    & npm install --save-dev @tools
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed (see the message above).' }
    # Husky turns the .husky folder on when "prepare" runs; make sure it ran even if package.json already existed.
    if (Test-Path -LiteralPath (Join-Path $root '.git')) { & npx husky }
    else { Write-Host '  NOTE: no .git folder here, so Git hooks were not turned on. Run "npx husky" inside the git folder.' -ForegroundColor Yellow }
} finally {
    Pop-Location
}

Write-Host ''
Write-Host 'Done.' -ForegroundColor Green
Write-Host 'Check client:   cd Frontend\saleproof-client ; npm run check'
Write-Host 'Run all apps:   .\run-all.ps1   (the shop pages now read from the API on port 4000)'
Write-Host 'Whole repo:     npm run lint   |   npm run format   |   npm run check   |   npm run deps:check'
Write-Host 'Commit style:   feat: text   fix: text   chore: text   (push.ps1 messages still work)'