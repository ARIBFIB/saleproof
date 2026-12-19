# change41.ps1 - Backend module 8: public read API for saleproof-client (shops, shop data, downloads)
#
# What it adds (Backend\saleproof-api):
#   GET /public/shops/:sub            a live shop (name, city, icon, id). Paused / pending / unknown = 404
#   GET /public/shops/:sub/data       the published data set that shop shows (records included)
#   GET /public/downloads             live downloads (files and links); can be hidden in Feature Toggles
#   GET /public/downloads/:id/file    the file itself (always downloaded, 30 per minute per address)
#   Tests for all of it (npm run check)
#
# Needs change40 first. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run (from the saleproof-admin folder, saved there as change1.ps1):  powershell -ExecutionPolicy Bypass -File .\change1.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find saleproof-api (Code2\Frontend\saleproof-admin -> Code2\Backend\saleproof-api) ----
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
if (-not $api) { Write-Host 'Could not find Backend\saleproof-api. Put this script inside the Code2 folder (for example in Frontend\saleproof-admin).' -ForegroundColor Red; exit 1 }
Write-Host ('Backend: ' + $api) -ForegroundColor Cyan

function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

# ---- 1. new files ----
$files = [ordered]@{}
$files['src\public\routes.ts'] = @'
import type { FastifyInstance } from "fastify";
import type { DatasetStore } from "../data/store.ts";
import type { DownloadStore } from "../downloads/store.ts";
import type { FileStorage } from "../files/storage.ts";
import { withDefaults } from "../site/features.ts";
import type { SiteStore } from "../site/store.ts";
import type { ShopStore } from "../shops/store.ts";

export type PublicDeps = { shops?: ShopStore; datasets?: DatasetStore; downloads?: DownloadStore; files?: FileStorage; site?: SiteStore };

const subParams = { type: "object", required: ["sub"], properties: { sub: { type: "string", pattern: "^[A-Za-z0-9-]{3,30}$" } } } as const;
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const CACHE = "public, max-age=30";

// What saleproof-client reads. No sign-in, read only. Only LIVE shops and PUBLISHED data are ever shown.
// A shop that is paused, pending or unknown looks the same (404), so nobody can list the shops that exist.
export async function publicApiRoutes(app: FastifyInstance, deps: PublicDeps): Promise<void> {
  const { shops, datasets, downloads, files, site } = deps;

  if (shops) {
    const liveShop = async (sub: string) => {
      const s = await shops.findShopBySub(sub.toLowerCase());
      return s && s.status === "live" ? s : null;
    };

    // The shop itself. `id` is what /public/site?shop=<id> wants.
    app.get<{ Params: { sub: string } }>("/public/shops/:sub", { schema: { params: subParams } }, async (req, reply) => {
      const s = await liveShop(req.params.sub);
      if (!s) return reply.status(404).send({ error: "Shop not found." });
      reply.header("cache-control", CACHE);
      return { shop: { id: s.id, name: s.name, city: s.city, sub: s.sub, icon: s.icon, hasData: s.datasetId !== null } };
    });

    // The published data set this shop shows (records included).
    if (datasets) {
      app.get<{ Params: { sub: string } }>("/public/shops/:sub/data", { schema: { params: subParams } }, async (req, reply) => {
        const s = await liveShop(req.params.sub);
        const d = s?.datasetId ? await datasets.findDataset(s.datasetId) : null;
        if (!s || !d || !d.published) return reply.status(404).send({ error: "No data for this shop." });
        reply.header("cache-control", CACHE);
        return { dataset: { name: d.name, layout: d.layout, map: d.map, records: d.records, publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null, rows: d.rows } };
      });
    }
  }

  if (downloads) {
    // The Downloads page can be switched off in Feature Toggles.
    const pageOn = async () => (site ? withDefaults((await site.getDoc("features")).live).downloads : true);

    app.get("/public/downloads", async (_req, reply) => {
      reply.header("cache-control", CACHE);
      if (!(await pageOn())) return { items: [], count: 0 };
      const items = (await downloads.listLive())
        .filter((d) => d.source === "link" || (d.fileName !== "" && files))
        .map((d) => ({
          id: d.id,
          title: d.title,
          desc: d.desc,
          version: d.version,
          platform: d.platform,
          size: d.source === "file" ? d.size : 0,
          // A file is fetched from this API; a link goes straight to its own address.
          url: d.source === "link" ? d.url : "/public/downloads/" + d.id + "/file",
          publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
        }));
      return { items, count: items.length };
    });

    if (files) {
      // Always downloaded, never opened in the browser. Slower limit because files can be large.
      app.get<{ Params: { id: string } }>(
        "/public/downloads/:id/file",
        { schema: { params: idParams }, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
        async (req, reply) => {
          const d = (await pageOn()) ? await downloads.findDownload(req.params.id) : null;
          if (!d || !d.published || !d.active || d.source !== "file") return reply.status(404).send({ error: "File not found." });
          const f = await files.open(d.id);
          if (!f) return reply.status(404).send({ error: "File not found." });
          return reply
            .header("content-type", "application/octet-stream")
            .header("content-length", f.size)
            .header("content-disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(d.originalName || d.fileName))
            .header("x-content-type-options", "nosniff")
            .send(f.stream);
        },
      );
    }
  }
}
'@
$files['tests\public.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

const ROWS = [{ name: "Phone", price: 100 }, { name: "Case", price: 5 }];

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
  ]);
  const deps = { shops: memoryShops(), datasets: memoryDatasets(), downloads: memoryDownloads(), files: memoryFiles(), site: memorySite() };
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops: deps.shops.store, datasets: deps.datasets.store, downloads: deps.downloads.store, files: deps.files.store, media: memoryMedia().store, site: deps.site.store },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const editor = { authorization: "Bearer " + token };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, editor };
}

test("public shop: only live shops are shown, everything else is 404", async () => {
  const { app, call, editor } = await setup();
  const made = (await call("POST", "/shops", editor, { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders" })).json().shop;
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "pending shop");
  assert.equal((await call("GET", "/public/shops/nobody")).statusCode, 404);
  await call("PATCH", "/shops/" + made.id, editor, { status: "live" });
  const res = await call("GET", "/public/shops/ALI-traders");
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["cache-control"], /max-age=30/);
  assert.deepEqual(res.json().shop, { id: made.id, name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", icon: null, hasData: false });
  await call("PATCH", "/shops/" + made.id, editor, { status: "paused" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "paused shop");
  assert.equal((await call("GET", "/public/shops/a_b")).statusCode, 400, "bad subdomain text");
  await app.close();
});

test("public shop data: only published data of a live shop", async () => {
  const { app, call, editor } = await setup();
  const shop = (await call("POST", "/shops", editor, { name: "Noor", sub: "noor-store" })).json().shop;
  await call("PATCH", "/shops/" + shop.id, editor, { status: "live" });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "no data set yet");
  const ds = (await call("POST", "/datasets", editor, { name: "Phones", layout: "store", map: { name: "name", price: "price" }, rows: ROWS })).json().dataset;
  await call("PATCH", "/shops/" + shop.id, editor, { datasetId: ds.id });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "draft data is never public");
  assert.equal((await call("GET", "/public/shops/noor-store")).json().shop.hasData, true);
  await call("POST", "/publish", editor, { scopes: ["datasets"] });
  const res = await call("GET", "/public/shops/noor-store/data");
  assert.equal(res.statusCode, 200);
  const d = res.json().dataset;
  assert.equal(d.layout, "store");
  assert.deepEqual(d.map, { name: "name", price: "price" });
  assert.deepEqual(d.rows, ROWS);
  assert.equal(d.records, 2);
  assert.ok(d.publishedAt);
  await call("PATCH", "/shops/" + shop.id, editor, { status: "pending" });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "shop not live");
  await app.close();
});

test("public downloads: live and on only; file and link; Feature Toggles can hide the page", async () => {
  const { app, call, editor } = await setup();
  assert.deepEqual((await call("GET", "/public/downloads")).json(), { items: [], count: 0 });
  const file = (await call("POST", "/downloads", editor, { title: "Windows app", version: "1.2", source: "file" })).json().download;
  await call("PUT", "/downloads/" + file.id + "/file", { ...editor, "content-type": "application/octet-stream", "x-file-name": "setup.exe" }, Buffer.from("MZ-binary"));
  await call("POST", "/downloads", editor, { title: "Android app", version: "2.0", source: "link", url: "https://play.example.com/app" });
  assert.equal((await call("GET", "/public/downloads")).json().count, 0, "drafts are not public");
  assert.equal((await call("GET", "/public/downloads/" + file.id + "/file")).statusCode, 404, "draft file is not public");
  await call("POST", "/publish", editor, { scopes: ["downloads"] });
  const list = (await call("GET", "/public/downloads")).json();
  assert.equal(list.count, 2);
  const win = list.items.find((i) => i.title === "Windows app");
  const and = list.items.find((i) => i.title === "Android app");
  assert.equal(win.url, "/public/downloads/" + file.id + "/file");
  assert.equal(win.platform, "windows");
  assert.equal(win.size, 9);
  assert.equal(and.url, "https://play.example.com/app");
  assert.equal(and.size, 0);
  const dl = await call("GET", win.url);
  assert.equal(dl.statusCode, 200);
  assert.equal(dl.body, "MZ-binary");
  assert.match(dl.headers["content-disposition"], /^attachment; filename\*=UTF-8''setup\.exe$/);
  assert.equal(dl.headers["x-content-type-options"], "nosniff");
  // switched off: gone from the list and the file is refused
  await call("PATCH", "/downloads/" + file.id, editor, { active: false });
  assert.equal((await call("GET", "/public/downloads")).json().count, 1);
  assert.equal((await call("GET", win.url)).statusCode, 404);
  await call("PATCH", "/downloads/" + file.id, editor, { active: true });
  await call("PUT", "/features/draft", editor, { features: { downloads: false } });
  await call("POST", "/publish", editor, { scopes: ["features"] });
  assert.equal((await call("GET", "/public/downloads")).json().count, 0, "page switched off in Feature Toggles");
  assert.equal((await call("GET", win.url)).statusCode, 404);
  assert.equal((await call("GET", "/public/downloads/nothex/file")).statusCode, 400);
  await app.close();
});
'@

# ---- 2. changes to files that already exist ----
$patches = @(
    @{ file = 'src\app.ts'; edits = @(
        @{ old = @'
import { settingsRoutes } from "./site/settingsRoutes.ts";
'@; new = @'
import { settingsRoutes } from "./site/settingsRoutes.ts";
import { publicApiRoutes } from "./public/routes.ts";
'@ }
        @{ old = @'
  app.get("/health", async (_req, reply) => {
'@; new = @'
  // Read-only routes for saleproof-client (no sign-in): live shops, published data, live downloads.
  await publicApiRoutes(app, { shops: deps.shops, datasets: deps.datasets, downloads: deps.downloads, files: deps.files, site: deps.site });

  app.get("/health", async (_req, reply) => {
'@ }
    ) }
)

# PROGRESS.md is only changed after the tests pass.
$progress = @(
    @{ file = 'PROGRESS.md'; edits = @(
        @{ old = @'
| 8 | Public read API: shops by subdomain, live data sets, downloads | Todo | |
'@; new = @'
| 8 | Public read API: GET /public/shops/:sub, /public/shops/:sub/data, /public/downloads, /public/downloads/:id/file | Done | change41 |
'@ }
        @{ old = @'
It needs no sign-in and is cached for 30 seconds.
'@; new = @'
It needs no sign-in and is cached for 30 seconds.
- Public shop routes show only shops that are live; a paused, pending or unknown shop is a plain 404. Shop data is shown only when its data set is published. Public downloads show only published and switched-on items, and the page can be hidden with the Downloads page switch in Feature Toggles. Download files are served by this API (the client site does not need them in its public folder). Visitors are limited to 30 file downloads a minute per address.
'@ }
    ) }
)

# ---- check everything BEFORE writing anything ----
$plan = @()
foreach ($p in $patches) {
    $path = Join-Path $api $p.file
    if (-not (Test-Path -LiteralPath $path)) { Write-Host ('Not found: ' + $path + '. Nothing changed.') -ForegroundColor Red; exit 1 }
    $r = Read-Lf $path
    $text = $r.text
    $todo = 0
    foreach ($e in $p.edits) {
        if ($text.Contains($e.new)) { continue }
        $n = Count-Of $text $e.old
        if ($n -ne 1) {
            Write-Host ('This file is not as expected: ' + $p.file) -ForegroundColor Red
            Write-Host ('Text not found (' + $n + ' times): ' + $e.old.Split("`n")[0]) -ForegroundColor Red
            Write-Host 'Nothing changed. Send me this message.' -ForegroundColor Red
            exit 1
        }
        $text = $text.Replace($e.old, $e.new)
        $todo++
    }
    $plan += @{ path = $path; text = $text; crlf = $r.crlf; todo = $todo; file = $p.file }
}

# ---- write ----
foreach ($rel in $files.Keys) {
    $path = Join-Path $api $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    Write-Text $path $files[$rel] $false
    Write-Host ('Wrote   ' + $rel) -ForegroundColor Green
}
foreach ($x in $plan) {
    if ($x.todo -gt 0) { Write-Text $x.path $x.text $x.crlf; Write-Host ('Updated ' + $x.file) -ForegroundColor Green }
    else { Write-Host ('Already ' + $x.file) }
}

# ---- test ----
$start = (Get-Location).Path
Set-Location -LiteralPath $api
try {
    Write-Host "`nRunning npm run check (typecheck + tests) ..." -ForegroundColor Cyan
    & npm run check
    if ($LASTEXITCODE -ne 0) { throw 'npm run check failed' }
} catch {
    Write-Host ($_.Exception.Message + '. PROGRESS.md was not changed. Send me the output above.') -ForegroundColor Red
    Set-Location -LiteralPath $start
    exit 1
}
Set-Location -LiteralPath $start

# ---- progress report (only after the tests passed) ----
foreach ($p in $progress) {
    $path = Join-Path $api $p.file
    $r = Read-Lf $path
    $text = $r.text
    foreach ($e in $p.edits) {
        if ($text.Contains($e.new)) { continue }
        if ((Count-Of $text $e.old) -eq 1) { $text = $text.Replace($e.old, $e.new) }
        else { Write-Host ('PROGRESS.md line not found, skipped: ' + $e.old.Split("`n")[0]) -ForegroundColor Yellow }
    }
    Write-Text $path $text $r.crlf
    Write-Host ('Updated ' + $p.file) -ForegroundColor Green
}

Write-Host "`nModule 8 (public read API) done. Tests passed." -ForegroundColor Green
Write-Host 'Try it (API running with npm run dev): open http://127.0.0.1:4000/public/site and /public/downloads in the browser.' -ForegroundColor Cyan