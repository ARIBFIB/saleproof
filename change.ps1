# change43.ps1 - Backend speed 2: memory cache for the public read API  +  old backup copies removed
#
# 1. Cache (Backend\saleproof-api, no new package):
#    saleproof-client reads /public/site, /public/shops/:sub, /public/shops/:sub/data and /public/downloads all day.
#    Now the answer is kept in memory for 15 seconds, and visitors who ask at the same moment share ONE database read.
#    Any successful change made through the API (publish, edit, rollback ...) empties the cache at once,
#    so edits still show immediately. Set PUBLIC_CACHE_SECONDS=0 in .env to switch it off (max 600).
#    Needs change42 first (it adds src\http\performance.ts).
#
# 2. Backups: this script makes NO backup copies, and it deletes the old ones:
#    every  .backup  folder and every  *.bak  file inside Frontend\* and Backend\* (not node_modules).
#    (The Backup & Restore screen / API for site data is a different thing and is NOT touched.)
#
# Safe to run twice. If a file does not look as expected, NOTHING is changed.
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
$root = Split-Path -Parent (Split-Path -Parent $api)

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

# ---- 1. read and check everything first ----
$files = @{
    app    = Join-Path $api 'src\app.ts'
    pub    = Join-Path $api 'src\public\routes.ts'
    site   = Join-Path $api 'src\site\publicRoutes.ts'
    server = Join-Path $api 'src\server.ts'
}
foreach ($k in $files.Keys) { if (-not (Test-Path -LiteralPath $files[$k])) { Fail ('Missing file: ' + $files[$k]) } }
$app = Read-Lf $files.app
$pub = Read-Lf $files.pub
$site = Read-Lf $files.site
$server = Read-Lf $files.server

if (-not $app.text.Contains('registerPerformance(app)')) { Fail 'Run change42 first (src\app.ts has no registerPerformance). Nothing changed.' }

# each edit: file text, search text, replacement text
$edits = New-Object System.Collections.ArrayList
function Add-Edit($doc, [string]$name, [string]$find, [string]$replace) {
    $f = Lf $find
    if ((Count-Of $doc.text $f) -ne 1) { Fail ($name + ': the code does not look as expected (not found exactly once). Nothing changed.') }
    [void]$edits.Add(@{ doc = $doc; find = $f; replace = (Lf $replace) })
}

if (-not $app.text.Contains('createPublicCache')) {
    Add-Edit $app 'app.ts import' 'import { registerPerformance } from "./http/performance.ts";' ('import { registerPerformance } from "./http/performance.ts";' + "`n" + 'import { createPublicCache } from "./http/cache.ts";')
    Add-Edit $app 'app.ts Deps' 'history?: HistoryStore };' 'history?: HistoryStore; publicCacheSeconds?: number };'
    Add-Edit $app 'app.ts hook' '  await registerPerformance(app);' @'
  await registerPerformance(app);

  // A few seconds of memory for what saleproof-client reads. Any successful change made through the API empties it at once.
  const publicCache = createPublicCache({ seconds: deps.publicCacheSeconds ?? 0 });
  app.addHook("onResponse", async (req, reply) => {
    const changes = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    if (changes && reply.statusCode < 400 && !req.url.startsWith("/auth/")) publicCache.clear();
  });
'@
    Add-Edit $app 'app.ts site routes' '      await publicRoutes(app, site);' '      await publicRoutes(app, site, publicCache);'
    Add-Edit $app 'app.ts public routes' 'await publicApiRoutes(app, { shops: deps.shops, datasets: deps.datasets, downloads: deps.downloads, files: deps.files, site: deps.site });' 'await publicApiRoutes(app, { shops: deps.shops, datasets: deps.datasets, downloads: deps.downloads, files: deps.files, site: deps.site, cache: publicCache });'
}
if (-not $pub.text.Contains('PublicCache')) {
    Add-Edit $pub 'public\routes.ts import' 'import type { ShopStore } from "../shops/store.ts";' ('import type { ShopStore } from "../shops/store.ts";' + "`n" + 'import type { PublicCache } from "../http/cache.ts";')
    Add-Edit $pub 'public\routes.ts deps' 'files?: FileStorage; site?: SiteStore };' 'files?: FileStorage; site?: SiteStore; cache?: PublicCache };'
    Add-Edit $pub 'public\routes.ts destructure' '  const { shops, datasets, downloads, files, site } = deps;' @'
  const { shops, datasets, downloads, files, site, cache } = deps;
  // Short memory cache (see http/cache.ts). Without one, every call goes straight to the database, as before.
  const cached = <T>(key: string, load: () => Promise<T>, big = false): Promise<T> => (cache ? cache.get(key, load, big) : load());
'@
    Add-Edit $pub 'public\routes.ts liveShop' @'
    const liveShop = async (sub: string) => {
      const s = await shops.findShopBySub(sub.toLowerCase());
      return s && s.status === "live" ? s : null;
    };
'@ @'
    const liveShop = (sub: string) =>
      cached("shop:" + sub.toLowerCase(), async () => {
        const s = await shops.findShopBySub(sub.toLowerCase());
        return s && s.status === "live" ? s : null;
      });
'@
    Add-Edit $pub 'public\routes.ts data set' '        const d = s?.datasetId ? await datasets.findDataset(s.datasetId) : null;' @'
        const dsId = s?.datasetId ?? null;
        const d = dsId ? await cached("dataset:" + dsId, () => datasets.findDataset(dsId), true) : null;
'@
    Add-Edit $pub 'public\routes.ts page switch' '    const pageOn = async () => (site ? withDefaults((await site.getDoc("features")).live).downloads : true);' '    const pageOn = async () => (site ? withDefaults((await cached("doc:features", () => site.getDoc("features"))).live).downloads : true);'
    Add-Edit $pub 'public\routes.ts downloads' '      const items = (await downloads.listLive())' '      const items = (await cached("downloads:live", () => downloads.listLive()))'
}
if (-not $site.text.Contains('PublicCache')) {
    Add-Edit $site 'site\publicRoutes.ts import' 'import type { SiteStore } from "./store.ts";' ('import type { SiteStore } from "./store.ts";' + "`n" + 'import type { PublicCache } from "../http/cache.ts";')
    Add-Edit $site 'site\publicRoutes.ts signature' 'export async function publicRoutes(app: FastifyInstance, site: SiteStore): Promise<void> {' 'export async function publicRoutes(app: FastifyInstance, site: SiteStore, cache?: PublicCache): Promise<void> {'
    Add-Edit $site 'site\publicRoutes.ts docs' '["content", "theme", "features", "ads"].map((k) => site.getDoc(k))' '["content", "theme", "features", "ads"].map((k) => (cache ? cache.get("doc:" + k, () => site.getDoc(k)) : site.getDoc(k)))'
}
if (-not $server.text.Contains('publicCacheSeconds')) {
    Add-Edit $server 'server.ts import' 'import { parseSecretsKey } from "./integrations/secrets.ts";' ('import { parseSecretsKey } from "./integrations/secrets.ts";' + "`n" + 'import { intFrom } from "./envNumber.ts";')
    Add-Edit $server 'server.ts option' 'history: mongoHistoryStore });' 'history: mongoHistoryStore, publicCacheSeconds: intFrom(process.env.PUBLIC_CACHE_SECONDS, 15, 0, 600) });'
}

# ---- 2. new files ----
$cacheTs = @'
// A very small memory cache for what saleproof-client reads (shops, data sets, live site settings).
// - An entry lives for a few seconds, so many visitors cost one database read instead of hundreds.
// - Visitors who ask at the same moment share one database read.
// - Any change made through the API calls clear(), so an edit shows up at once, not after the time runs out.
// - "big" entries (whole data sets) have their own, smaller limit so memory stays small.
// It lives inside one server process. With several processes, an edit can take up to the cache time to show on the others.

export type PublicCache = {
  get<T>(key: string, load: () => Promise<T>, big?: boolean): Promise<T>;
  clear(): void;
  size(): number;
};

export type CacheOptions = { seconds: number; max?: number; maxBig?: number; now?: () => number };

type Entry = { value: unknown; until: number };

export function createPublicCache(opts: CacheOptions): PublicCache {
  const ttl = Math.max(0, opts.seconds) * 1000;
  const max = opts.max ?? 500;
  const maxBig = opts.maxBig ?? 20;
  const now = opts.now ?? Date.now;
  const small = new Map<string, Entry>();
  const large = new Map<string, Entry>();
  const pending = new Map<string, Promise<unknown>>();
  // Goes up on every clear(), so an answer that was still being read before a change is not kept.
  let generation = 0;

  function get<T>(key: string, load: () => Promise<T>, big = false): Promise<T> {
    if (ttl <= 0) return load();
    const store = big ? large : small;
    const hit = store.get(key);
    if (hit) {
      if (hit.until > now()) {
        store.delete(key);
        store.set(key, hit); // the most recently used entry goes last
        return Promise.resolve(hit.value as T);
      }
      store.delete(key);
    }
    const waiting = pending.get(key);
    if (waiting) return waiting as Promise<T>;
    const startedIn = generation;
    const p: Promise<T> = (async () => load())()
      .then((value) => {
        if (startedIn === generation) {
          store.set(key, { value, until: now() + ttl });
          const limit = big ? maxBig : max;
          while (store.size > limit) {
            const oldest = store.keys().next().value;
            if (oldest === undefined) break;
            store.delete(oldest);
          }
        }
        return value;
      })
      .finally(() => {
        if (pending.get(key) === p) pending.delete(key);
      });
    pending.set(key, p);
    return p;
  }

  function clear(): void {
    generation++;
    small.clear();
    large.clear();
    pending.clear();
  }

  return { get, clear, size: () => small.size + large.size };
}
'@

$cacheTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { createPublicCache } from "../src/http/cache.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

test("cache: seconds 0 means no cache at all", async () => {
  const c = createPublicCache({ seconds: 0 });
  let n = 0;
  await c.get("k", async () => ++n);
  await c.get("k", async () => ++n);
  assert.equal(n, 2);
  assert.equal(c.size(), 0);
});

test("cache: an answer is reused until its time is up", async () => {
  let t = 1000;
  const c = createPublicCache({ seconds: 10, now: () => t });
  let n = 0;
  assert.equal(await c.get("k", async () => ++n), 1);
  t += 9000;
  assert.equal(await c.get("k", async () => ++n), 1, "still fresh");
  t += 2000;
  assert.equal(await c.get("k", async () => ++n), 2, "expired, read again");
});

test("cache: a missing thing (null) is kept too, an error is not", async () => {
  const c = createPublicCache({ seconds: 10 });
  let n = 0;
  assert.equal(await c.get("none", async () => (n++, null)), null);
  assert.equal(await c.get("none", async () => (n++, null)), null);
  assert.equal(n, 1);
  await assert.rejects(c.get("bad", async () => { throw new Error("db down"); }), /db down/);
  assert.equal(await c.get("bad", async () => "ok"), "ok");
});

test("cache: visitors at the same moment share one read", async () => {
  const c = createPublicCache({ seconds: 10 });
  let n = 0;
  const slow = async () => { n++; await new Promise((r) => setTimeout(r, 30)); return "v"; };
  const all = await Promise.all([c.get("k", slow), c.get("k", slow), c.get("k", slow)]);
  assert.deepEqual(all, ["v", "v", "v"]);
  assert.equal(n, 1);
});

test("cache: clear() empties it, and a read that started before the clear is not kept", async () => {
  const c = createPublicCache({ seconds: 10 });
  await c.get("a", async () => 1);
  assert.equal(c.size(), 1);
  c.clear();
  assert.equal(c.size(), 0);
  let release = () => {};
  const gate = new Promise((r) => { release = r; });
  const old = c.get("k", async () => { await gate; return "old"; });
  c.clear();
  release();
  assert.equal(await old, "old");
  assert.equal(await c.get("k", async () => "new"), "new", "the old answer was not stored");
});

test("cache: the oldest entries go first when it is full", async () => {
  const c = createPublicCache({ seconds: 10, max: 2 });
  await c.get("a", async () => 1);
  await c.get("b", async () => 2);
  await c.get("a", async () => 99); // a is used again, so b is now the oldest
  await c.get("c", async () => 3);
  assert.equal(c.size(), 2);
  assert.equal(await c.get("a", async () => 100), 1, "a stayed");
  assert.equal(await c.get("b", async () => 200), 200, "b was dropped");
});

async function setup(seconds) {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([await owner({ id: "a".repeat(24) }), { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash }]);
  const deps = { shops: memoryShops(), datasets: memoryDatasets(), downloads: memoryDownloads(), files: memoryFiles(), site: memorySite() };
  const calls = { getDoc: 0, findShopBySub: 0 };
  const site = { ...deps.site.store, getDoc: async (k) => { calls.getDoc++; return deps.site.store.getDoc(k); } };
  const shops = { ...deps.shops.store, findShopBySub: async (s) => { calls.findShopBySub++; return deps.shops.store.findShopBySub(s); } };
  const extra = seconds === undefined ? {} : { publicCacheSeconds: seconds };
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops, datasets: deps.datasets.store, downloads: deps.downloads.store, files: deps.files.store, media: memoryMedia().store, site, ...extra },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const editor = { authorization: "Bearer " + token };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, editor, calls };
}

test("public site: read once for many visitors, a publish shows at once", async () => {
  const { app, call, editor, calls } = await setup(60);
  for (let i = 0; i < 3; i++) assert.equal((await call("GET", "/public/site")).statusCode, 200);
  assert.equal(calls.getDoc, 4, "content, theme, features and ads were read once, not three times");
  await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Home", ur: "x" } } });
  await call("POST", "/publish", editor);
  const body = (await call("GET", "/public/site")).json();
  assert.equal(body.content["nav.home"].en, "Home", "the cache was emptied by the publish");
  await app.close();
});

test("public shop: a change shows at once, also for a shop that was missing", async () => {
  const { app, call, editor, calls } = await setup(60);
  const made = (await call("POST", "/shops", editor, { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders" })).json().shop;
  const before = calls.findShopBySub;
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404);
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404);
  assert.equal(calls.findShopBySub - before, 1, "the second 404 came from memory");
  await call("PATCH", "/shops/" + made.id, editor, { status: "live" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 200, "going live shows at once");
  await call("PATCH", "/shops/" + made.id, editor, { status: "paused" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "pausing shows at once");
  await app.close();
});

test("a refused change (400) does not empty the cache; without the setting there is no cache", async () => {
  const { app, call, editor, calls } = await setup(60);
  await call("GET", "/public/site");
  const first = calls.getDoc;
  assert.equal((await call("POST", "/shops", editor, { name: "" })).statusCode, 400);
  await call("GET", "/public/site");
  assert.equal(calls.getDoc, first, "still cached after a refused change");
  await app.close();

  const off = await setup();
  await off.call("GET", "/public/site");
  await off.call("GET", "/public/site");
  assert.equal(off.calls.getDoc, 8, "default: every visit reads the database");
  await off.app.close();
});
'@

# ---- 3. write ----
$crlf = $app.crlf
Write-Text (Join-Path $api 'src\http\cache.ts') $cacheTs $crlf
Write-Text (Join-Path $api 'tests\cache.test.mjs') $cacheTest $crlf
Write-Host 'Wrote src\http\cache.ts, tests\cache.test.mjs' -ForegroundColor Green

foreach ($e in $edits) { $e.doc.text = $e.doc.text.Replace($e.find, $e.replace) }
foreach ($k in $files.Keys) {
    $doc = @{ app = $app; pub = $pub; site = $site; server = $server }[$k]
    Write-Text $files[$k] $doc.text $doc.crlf
}
if ($edits.Count -gt 0) { Write-Host ('Patched ' + $edits.Count + ' places in app.ts, public\routes.ts, site\publicRoutes.ts, server.ts') -ForegroundColor Green } else { Write-Host 'Code already patched' -ForegroundColor Yellow }

$envPath = Join-Path $api '.env.example'
if (Test-Path -LiteralPath $envPath) {
    $e = Read-Lf $envPath
    if (-not $e.text.Contains('PUBLIC_CACHE_SECONDS')) {
        $txt = $e.text
        if (-not $txt.EndsWith("`n")) { $txt += "`n" }
        $txt += "# How long the public read answers (/public/...) are kept in memory. Changes made in the admin empty it at once. 0 = off, max 600.`n# PUBLIC_CACHE_SECONDS=15`n"
        Write-Text $envPath $txt $e.crlf
        Write-Host 'Updated .env.example' -ForegroundColor Green
    }
}

# ---- 4. remove old backup copies (this script makes none) ----
$removed = 0
$projects = @()
foreach ($group in @('Frontend', 'Backend')) {
    $g = Join-Path $root $group
    if (Test-Path -LiteralPath $g) { $projects += Get-ChildItem -LiteralPath $g -Directory | Where-Object { $_.Name -ne 'node_modules' } }
}
foreach ($p in $projects) {
    $bk = Join-Path $p.FullName '.backup'
    if (Test-Path -LiteralPath $bk) { Remove-Item -LiteralPath $bk -Recurse -Force; $removed++; Write-Host ('Deleted ' + $bk) -ForegroundColor Yellow }
    $places = @($p.FullName)
    $found = @()
    foreach ($sub in @('src', 'tests', 'public')) {
        $s = Join-Path $p.FullName $sub
        if (Test-Path -LiteralPath $s) { $found += Get-ChildItem -LiteralPath $s -Recurse -File -Filter '*.bak' -ErrorAction SilentlyContinue }
    }
    $found += Get-ChildItem -LiteralPath $p.FullName -File -Filter '*.bak' -ErrorAction SilentlyContinue
    foreach ($f in $found) { Remove-Item -LiteralPath $f.FullName -Force; $removed++; Write-Host ('Deleted ' + $f.FullName) -ForegroundColor Yellow }
}
if (Test-Path -LiteralPath $root) {
    foreach ($f in (Get-ChildItem -LiteralPath $root -File -Filter '*.bak' -ErrorAction SilentlyContinue)) { Remove-Item -LiteralPath $f.FullName -Force; $removed++; Write-Host ('Deleted ' + $f.FullName) -ForegroundColor Yellow }
}
Write-Host ('Backup copies removed: ' + $removed) -ForegroundColor Green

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
Write-Host 'Done. Restart the API (npm run dev). Public answers are now cached for 15 seconds; admin changes empty the cache at once.' -ForegroundColor Green
Write-Host 'Then run  git status  and push: the deleted .backup files will show as deleted.' -ForegroundColor Green