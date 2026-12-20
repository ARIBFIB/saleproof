# change44.ps1 - Backend speed 3: faster Overview, load test (autocannon), rate limit you can set
#
# What it does (Backend\saleproof-api):
#   1. GET /overview asked the database one thing after another (4 counts + one read per settings page).
#      Now everything is asked at the same time, so the Overview waits for the slowest one, not for the sum.
#      The answer is exactly the same as before.
#   2. npm run load : a load test with autocannon (developer tool only, never part of the running API).
#      It prints requests per second and latency (p50 / p97.5 / p99) for /health, /public/site, /public/downloads,
#      and, when you give them, a shop's data and /overview.  Use it before and after a change to see the difference.
#   3. RATE_LIMIT_MAX in .env (default stays 200 per minute per address). A load test from one PC would otherwise be
#      stopped by the rate limit (429) after 200 requests. Never set it high on a real server.
#
# No backup copies are made. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find saleproof-api ----
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$api = $null
foreach ($start in @($here, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $api) {
        $try = Join-Path $d 'Backend\saleproof-api'
        if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $api = $try }
        $d = Split-Path -Parent $d
    }
}
if (-not $api) { Write-Host 'Could not find Backend\saleproof-api. Put this script inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Backend: ' + $api) -ForegroundColor Cyan

function Lf([string]$s) { return $s.Replace("`r`n", "`n") }
function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    $dir = Split-Path -Parent $path
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}
function Fail([string]$msg) { Write-Host $msg -ForegroundColor Red; exit 1 }

# ---- 1. check everything first ----
$appPath = Join-Path $api 'src\app.ts'
$ovPath = Join-Path $api 'src\overview\routes.ts'
$pkgPath = Join-Path $api 'package.json'
foreach ($p in @($appPath, $ovPath, $pkgPath)) { if (-not (Test-Path -LiteralPath $p)) { Fail ('Missing file: ' + $p) } }
$app = Read-Lf $appPath
$ov = Read-Lf $ovPath
if (-not $app.text.Contains('registerPerformance(app)')) { Fail 'Run change42 and change43 first. Nothing changed.' }

$edits = New-Object System.Collections.ArrayList
function Add-Edit($doc, [string]$name, [string]$find, [string]$replace) {
    $f = Lf $find
    if ((Count-Of $doc.text $f) -ne 1) { Fail ($name + ': the code does not look as expected (not found exactly once). Nothing changed.') }
    [void]$edits.Add(@{ doc = $doc; find = $f; replace = (Lf $replace) })
}

if (-not $app.text.Contains('RATE_LIMIT_MAX')) {
    Add-Edit $app 'app.ts import' 'import { createPublicCache } from "./http/cache.ts";' ('import { createPublicCache } from "./http/cache.ts";' + "`n" + 'import { intFrom } from "./envNumber.ts";')
    Add-Edit $app 'app.ts rate limit' '  await app.register(rateLimit, { max: 200, timeWindow: "1 minute" });' '  await app.register(rateLimit, { max: intFrom(process.env.RATE_LIMIT_MAX, 200, 1, 100_000_000), timeWindow: "1 minute" });'
}
if (-not $ov.text.Contains('Promise.all')) {
    Add-Edit $ov 'overview\routes.ts' @'
    const out: Record<string, unknown> = {};
    let waiting = 0;
    if (deps.shops) out.shops = await deps.shops.countByStatus();
    if (deps.datasets) {
      const s = await deps.datasets.stats();
      out.datasets = s;
      waiting += s.drafts;
    }
    if (deps.media) out.media = await deps.media.stats();
    if (deps.downloads) {
      const s = await deps.downloads.stats();
      out.downloads = s;
      waiting += s.drafts;
    }
    if (deps.site) {
      for (const id of KIND_IDS) if (KINDS[id].pending((await deps.site.getDoc(id)).draft)) waiting++;
    }
    out.waitingToPublish = waiting;
    return out;
'@ @'
    const site = deps.site;
    // Everything is asked at the same time, so the screen waits for the slowest answer, not for the sum of them.
    const [shops, datasets, media, downloads, docs] = await Promise.all([
      deps.shops ? deps.shops.countByStatus() : undefined,
      deps.datasets ? deps.datasets.stats() : undefined,
      deps.media ? deps.media.stats() : undefined,
      deps.downloads ? deps.downloads.stats() : undefined,
      site ? Promise.all(KIND_IDS.map((id) => site.getDoc(id))) : undefined,
    ]);
    const out: Record<string, unknown> = {};
    let waiting = 0;
    if (shops) out.shops = shops;
    if (datasets) {
      out.datasets = datasets;
      waiting += datasets.drafts;
    }
    if (media) out.media = media;
    if (downloads) {
      out.downloads = downloads;
      waiting += downloads.drafts;
    }
    if (docs) KIND_IDS.forEach((id, i) => { if (KINDS[id].pending(docs[i]?.draft)) waiting++; });
    out.waitingToPublish = waiting;
    return out;
'@
}

# ---- 2. new files ----
$loadTest = @'
// Load test for the API (autocannon). Start the API first (npm run dev), then in another window:  npm run load
//
// For a fair test start the API with a high rate limit, because one PC would hit the normal limit (429) after 200 requests:
//   $env:RATE_LIMIT_MAX = "1000000"; npm run dev
// Compare with and without the public cache:  $env:PUBLIC_CACHE_SECONDS = "0"  (off)  or  "15"  (on, the default)
//
// Settings (all optional, environment variables):
//   LOAD_URL          where the API runs (default http://127.0.0.1:4000, only this PC unless LOAD_ALLOW_REMOTE=1)
//   LOAD_SECONDS      how long each address is tested (default 10)
//   LOAD_CONNECTIONS  visitors at the same time (default 50)
//   LOAD_SHOP         the subdomain of a LIVE shop, to also test its published data
//   LOAD_TOKEN        an admin session token, to also test /overview
import autocannon from "autocannon";

function num(text, fallback, min, max) {
  const n = Number(text);
  return text !== undefined && text !== "" && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

const base = (process.env.LOAD_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");
const seconds = num(process.env.LOAD_SECONDS, 10, 1, 120);
const connections = num(process.env.LOAD_CONNECTIONS, 50, 1, 500);
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base);
if (!isLocal && process.env.LOAD_ALLOW_REMOTE !== "1") {
  console.error("Refused: " + base + " is not this PC. A load test can knock a real server over. Set LOAD_ALLOW_REMOTE=1 only if you own it.");
  process.exit(1);
}

const targets = [{ name: "health", path: "/health" }, { name: "public site", path: "/public/site" }, { name: "public downloads", path: "/public/downloads" }];
const shop = process.env.LOAD_SHOP?.trim().toLowerCase();
if (shop) {
  targets.push({ name: "public shop", path: "/public/shops/" + encodeURIComponent(shop) });
  targets.push({ name: "public shop data", path: "/public/shops/" + encodeURIComponent(shop) + "/data" });
}
const token = process.env.LOAD_TOKEN?.trim();
if (token) targets.push({ name: "overview (admin)", path: "/overview", auth: true });

console.log("Testing " + base + " with " + connections + " visitors, " + seconds + " seconds per address.\n");
const rows = [];
for (const t of targets) {
  const result = await autocannon({
    url: base + t.path,
    connections,
    duration: seconds,
    headers: { "accept-encoding": "gzip", ...(t.auth ? { authorization: "Bearer " + token } : {}) },
  });
  rows.push({
    address: t.path,
    "req/sec": Math.round(result.requests.average),
    "p50 ms": result.latency.p50,
    "p97.5 ms": result.latency.p97_5,
    "p99 ms": result.latency.p99,
    "MB/sec": Number((result.throughput.average / 1048576).toFixed(2)),
    errors: result.errors + result.timeouts,
    "not 2xx": result.non2xx,
  });
}
console.log("");
console.table(rows);
if (rows.some((r) => r["not 2xx"] > 0)) {
  console.log("Some answers were not 200. 429 means the rate limit stopped the test: restart the API with RATE_LIMIT_MAX=1000000. 404 on a shop means it is not live or has no published data.");
}
'@

$overviewTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { KIND_IDS } from "../src/site/kinds.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

// Wraps one store method: it records when it starts and ends, and takes a little time.
function slow(log, name, owner_, method) {
  return async (...args) => {
    log.push("start " + name);
    await new Promise((resolve) => setTimeout(resolve, 25));
    const value = await owner_[method](...args);
    log.push("end " + name);
    return value;
  };
}

test("overview: every count is asked at the same time, the answer is the same", async () => {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([await owner({ id: "a".repeat(24) }), { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash }]);
  const shops = memoryShops();
  const datasets = memoryDatasets();
  const downloads = memoryDownloads();
  const media = memoryMedia();
  const site = memorySite();
  const log = [];
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    {
      ping: async () => true,
      store: mem.store,
      admin: mem.store,
      shops: { ...shops.store, countByStatus: slow(log, "shops", shops.store, "countByStatus") },
      datasets: { ...datasets.store, stats: slow(log, "datasets", datasets.store, "stats") },
      downloads: { ...downloads.store, stats: slow(log, "downloads", downloads.store, "stats") },
      media: { ...media.store, stats: slow(log, "media", media.store, "stats") },
      files: memoryFiles().store,
      site: { ...site.store, getDoc: slow(log, "doc", site.store, "getDoc") },
    },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const res = await app.inject({ method: "GET", url: "/overview", headers: { authorization: "Bearer " + token } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.json()), ["shops", "datasets", "media", "downloads", "waitingToPublish"]);
  assert.equal(res.json().waitingToPublish, 0);

  const starts = log.filter((l) => l.startsWith("start"));
  assert.equal(starts.length, 4 + KIND_IDS.length, "every count and every settings page was read once");
  const lastStart = log.map((l, i) => (l.startsWith("start") ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const firstEnd = log.findIndex((l) => l.startsWith("end"));
  assert.ok(firstEnd > lastStart, "all reads started before the first one finished");
  await app.close();
});
'@

$rateTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";

const cfg = { corsOrigins: [], logLevel: "silent" };

test("rate limit: RATE_LIMIT_MAX sets how many requests a minute one address may make", async () => {
  process.env.RATE_LIMIT_MAX = "2";
  try {
    const app = await buildApp(cfg, { ping: async () => true });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await app.inject({ url: "/health" })).statusCode);
    assert.deepEqual(codes, [200, 200, 429, 429]);
    await app.close();
  } finally {
    delete process.env.RATE_LIMIT_MAX;
  }
});

test("rate limit: a wrong RATE_LIMIT_MAX falls back to 200", async () => {
  process.env.RATE_LIMIT_MAX = "lots";
  try {
    const app = await buildApp(cfg, { ping: async () => true });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await app.inject({ url: "/health" })).statusCode);
    assert.deepEqual(codes, [200, 200, 200, 200, 200]);
    await app.close();
  } finally {
    delete process.env.RATE_LIMIT_MAX;
  }
});
'@

# ---- 3. install autocannon (developer tool) and the npm script ----
$pkgText = [IO.File]::ReadAllText($pkgPath)
if (-not $pkgText.Contains('"autocannon"')) {
    Write-Host 'Installing autocannon (dev only) ...' -ForegroundColor Cyan
    Push-Location $api
    $ErrorActionPreference = 'Continue'
    & npm install --save-dev autocannon
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    Pop-Location
    if ($code -ne 0) { Fail 'npm install failed. Nothing else was changed.' }
}
if (-not (([IO.File]::ReadAllText($pkgPath)).Contains('"load"'))) {
    Push-Location $api
    $ErrorActionPreference = 'Continue'
    & npm pkg set 'scripts.load=node scripts/loadtest.mjs'
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    Pop-Location
    if ($code -ne 0) { Fail 'Could not add the "load" script to package.json.' }
}

# ---- 4. write ----
$crlf = $app.crlf
Write-Text (Join-Path $api 'scripts\loadtest.mjs') $loadTest $crlf
Write-Text (Join-Path $api 'tests\overview.test.mjs') $overviewTest $crlf
Write-Text (Join-Path $api 'tests\ratelimit.test.mjs') $rateTest $crlf
Write-Host 'Wrote scripts\loadtest.mjs, tests\overview.test.mjs, tests\ratelimit.test.mjs' -ForegroundColor Green

foreach ($e in $edits) { $e.doc.text = $e.doc.text.Replace($e.find, $e.replace) }
Write-Text $appPath $app.text $app.crlf
Write-Text $ovPath $ov.text $ov.crlf
if ($edits.Count -gt 0) { Write-Host ('Patched ' + $edits.Count + ' places in app.ts and overview\routes.ts') -ForegroundColor Green } else { Write-Host 'Code already patched' -ForegroundColor Yellow }

$envPath = Join-Path $api '.env.example'
if (Test-Path -LiteralPath $envPath) {
    $e = Read-Lf $envPath
    if (-not $e.text.Contains('RATE_LIMIT_MAX')) {
        $txt = $e.text
        if (-not $txt.EndsWith("`n")) { $txt += "`n" }
        $txt += "# Requests per minute from one address (default 200). Raise it only to run a load test on your own PC (npm run load), never on a real server.`n# RATE_LIMIT_MAX=200`n"
        Write-Text $envPath $txt $e.crlf
        Write-Host 'Updated .env.example' -ForegroundColor Green
    }
}

# ---- 5. check ----
Write-Host ''
Write-Host 'Running typecheck and tests (npm run check) ...' -ForegroundColor Cyan
Push-Location $api
$ErrorActionPreference = 'Continue'
& npm run check
$code = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
Pop-Location
if ($code -ne 0) { Write-Host 'Check FAILED. Copy the red lines above and send them to Claude.' -ForegroundColor Red; exit 1 }
Write-Host ''
Write-Host 'Done. To measure speed: start the API in one window with a high limit, test in another:' -ForegroundColor Green
Write-Host '   $env:RATE_LIMIT_MAX = "1000000"; npm run dev' -ForegroundColor Green
Write-Host '   $env:LOAD_SHOP = "your-live-shop"; npm run load' -ForegroundColor Green
Write-Host 'Run it once with $env:PUBLIC_CACHE_SECONDS = "0" and once with "15" to see what the cache gives you.' -ForegroundColor Green