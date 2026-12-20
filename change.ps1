# change45.ps1 - Media Library thumbnails (Backend + Admin)
#
# Problem: the Media Library grid loaded every picture at full size (up to 25 MB each, 24 per page).
# Fix: the server makes a small WebP picture (320 px) on first use and keeps it in memory. The grid asks for that one.
#      The big picture is only read in the "File details" panel and for Download.
#
# Backend (Backend\saleproof-api):
#   NEW  src\files\thumb.ts          resizes pictures with the npm package "sharp" (3 at a time, 40 million pixel limit)
#   NEW  tests\thumb.test.mjs        tests: small WebP, keeps the shape, sign-in needed, 404 / 415, deleted file
#   EDIT src\media\routes.ts         new route  GET /media/:id/thumb  (+ the thumbnail is forgotten when a file is deleted)
#   EDIT PROGRESS.md                 one row + one note
#   npm install sharp                (only if missing)
# Admin (Frontend\saleproof-admin):
#   EDIT src\lib\mediaApi.ts         mediaThumbPath()
#   NEW  tests\mediaThumb.test.mjs
#   EDIT src\components\MediaLibraryApi.tsx   the grid uses the thumbnail (SVG uses the file itself)
#
# Needs change43 and change44 to be applied first.
# No backup files are created. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change45.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Find-Dir([string]$rel) {
    $found = $null
    foreach ($start in @($PSScriptRoot, (Get-Location).Path)) {
        $d = $start
        while ($d -and -not $found) {
            $try = Join-Path $d $rel
            if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $found = $try }
            $d = Split-Path -Parent $d
        }
    }
    return $found
}
$api = Find-Dir 'Backend\saleproof-api'
$adm = Find-Dir 'Frontend\saleproof-admin'
if (-not $api -or -not $adm) { Write-Host 'Could not find Backend\saleproof-api and Frontend\saleproof-admin. Put this script inside the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Backend: ' + $api) -ForegroundColor Cyan
Write-Host ('Admin:   ' + $adm) -ForegroundColor Cyan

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
function Lf([string]$s) { return $s.Replace("`r`n", "`n") }

# ---- 1. new files ----
$apiFiles = [ordered]@{}
$apiFiles['src\files\thumb.ts'] = @'
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import type { FileStorage } from "./storage.ts";

// Small pictures for the Media Library grid, so a page of 24 pictures does not load 24 full photos.
// Made on the first request, then kept in memory (a restart just makes them again). Nothing is written to disk.
const SIZE = 320;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000; // refuses "picture bombs" that are small in bytes but huge when opened
const KEEP = 300; // thumbnails kept in memory (about 10-20 KB each)
const AT_ONCE = 3; // pictures resized at the same moment, so the server stays free for other visitors

// Only real pictures. SVG and anything unknown is refused here (the screen shows its own placeholder or the file).
const PICTURES = ["jpg", "png", "apng", "gif", "webp", "avif"];

const kept = new Map<string, Buffer>();
const making = new Map<string, Promise<Buffer | null | "missing">>();
let running = 0;
const waiting: Array<() => void> = [];

async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await job();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function readAll(files: FileStorage, id: string): Promise<Buffer | null> {
  const f = await files.open(id);
  if (!f) return null;
  const chunks: Buffer[] = [];
  let have = 0;
  try {
    for await (const c of f.stream) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array);
      have += b.length;
      if (have > MAX_INPUT_BYTES) return Buffer.alloc(0);
      chunks.push(b);
    }
  } finally {
    f.stream.destroy();
  }
  return Buffer.concat(chunks);
}

async function build(files: FileStorage, id: string): Promise<Buffer | null | "missing"> {
  const input = await readAll(files, id);
  if (!input) return "missing";
  if (input.length === 0) return null;
  const found = await fileTypeFromBuffer(input);
  if (!found || !PICTURES.includes(found.ext)) return null;
  try {
    return await slot(() =>
      sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
        .rotate() // follow the camera's "which way is up"
        .resize({ width: SIZE, height: SIZE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer(),
    );
  } catch {
    return null; // a broken or too big picture
  }
}

// Returns the thumbnail (WebP), null when the file is not a picture that can be resized, "missing" when there is no file.
export async function makeThumb(files: FileStorage, id: string): Promise<Buffer | null | "missing"> {
  const have = kept.get(id);
  if (have) return have;
  let job = making.get(id);
  if (!job) {
    // Visitors asking for the same picture at the same moment share one job.
    job = build(files, id)
      .then((out) => {
        if (out && out !== "missing") {
          kept.set(id, out);
          if (kept.size > KEEP) kept.delete(kept.keys().next().value as string);
        }
        return out;
      })
      .finally(() => making.delete(id));
    making.set(id, job);
  }
  return job;
}

export function forgetThumb(id: string): void {
  kept.delete(id);
}
'@
$apiFiles['tests\thumb.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "b".repeat(24), role: "Editor", email: "ed@x.com" }),
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const md = memoryMedia();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, media: md.store, downloads: memoryDownloads().store, files: fm.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const editor = as("b".repeat(24));
  const viewer = as("c".repeat(24));
  const up = async (name, body, type = "image/png") => {
    const r = await app.inject({ method: "POST", url: "/media", headers: { ...editor, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type }, payload: body });
    return r;
  };
  const thumb = (id, h = viewer) => app.inject({ method: "GET", url: "/media/" + id + "/thumb", headers: h });
  return { app, fm, up, thumb };
}

// A real 1000 x 600 picture, made on the spot.
const big = (fmt) => sharp({ create: { width: 1000, height: 600, channels: 3, background: { r: 200, g: 60, b: 60 } } })[fmt]().toBuffer();

test("thumb: a big picture comes back small, as WebP, with cache headers", async () => {
  const { app, up, thumb } = await setup();
  const png = await big("png");
  const id = (await up("big.png", png)).json().media.id;
  const r = await thumb(id);
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers["content-type"], "image/webp");
  assert.match(r.headers["cache-control"], /private/);
  const meta = await sharp(r.rawPayload).metadata();
  assert.equal(meta.format, "webp");
  assert.ok(meta.width <= 320 && meta.height <= 320, "fits in 320 x 320");
  assert.equal(meta.width, 320);
  assert.equal(meta.height, 192, "keeps the shape");
  assert.ok(r.rawPayload.length < png.length, "smaller than the original");
  const again = await thumb(id);
  assert.deepEqual(again.rawPayload, r.rawPayload, "same answer the second time");
  const jpg = (await up("photo.jpg", await big("jpeg"), "image/jpeg")).json().media.id;
  assert.equal((await thumb(jpg)).statusCode, 200);
  await app.close();
});

test("thumb: sign-in needed, unknown id is 404, other kinds and broken pictures are 415", async () => {
  const { app, up, thumb } = await setup();
  const id = (await up("a.png", await big("png"))).json().media.id;
  assert.equal((await thumb(id, {})).statusCode, 401);
  assert.equal((await thumb("e".repeat(24))).statusCode, 404);
  assert.equal((await thumb("not-an-id")).statusCode, 400);
  const pdf = (await up("doc.pdf", Buffer.from("%PDF-1.4 hello"), "application/pdf")).json().media.id;
  assert.equal((await thumb(pdf)).statusCode, 415, "not a picture");
  const svg = (await up("logo.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml")).json().media.id;
  assert.equal((await thumb(svg)).statusCode, 415, "svg is shown as the file itself");
  const broken = (await up("broken.png", Buffer.from("not really a picture"))).json().media.id;
  assert.equal((await thumb(broken)).statusCode, 415, "cannot be opened");
  await app.close();
});

test("thumb: a deleted picture has no thumbnail any more", async () => {
  const { app, up, thumb } = await setup();
  const id = (await up("gone.png", await big("png"))).json().media.id;
  assert.equal((await thumb(id)).statusCode, 200);
  const del = await app.inject({ method: "DELETE", url: "/media/" + id, headers: { authorization: "Bearer t-" + "b".repeat(30) } });
  assert.equal(del.statusCode, 204);
  assert.equal((await thumb(id)).statusCode, 404);
  await app.close();
});
'@
$admFiles = [ordered]@{}
$admFiles['tests\mediaThumb.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { mediaThumbPath } from "../src/lib/mediaApi.ts";

test("mediaThumbPath uses the small picture, but the file itself for SVG", () => {
  assert.equal(mediaThumbPath({ id: "abc", name: "a.png", type: "image/png" }), "/media/abc/thumb");
  assert.equal(mediaThumbPath({ id: "abc", name: "a.JPG", type: "image/jpeg" }), "/media/abc/thumb");
  assert.equal(mediaThumbPath({ id: "abc", name: "logo.svg", type: "image/svg+xml" }), "/media/abc/file");
  assert.equal(mediaThumbPath({ id: "abc", name: "LOGO.SVG", type: "application/octet-stream" }), "/media/abc/file");
  assert.equal(mediaThumbPath({ id: "abc", name: "x", type: "image/svg+xml" }), "/media/abc/file");
});
'@
$admAppend = @'
// The small picture for the grid (see GET /media/:id/thumb). SVG has no thumbnail: it is small, so the file itself is used.
export function mediaThumbPath(m: { id: string; name: string; type?: string }): string {
  const svg = m.type === "image/svg+xml" || m.name.toLowerCase().endsWith(".svg");
  return svg ? mediaFilePath(m.id) : "/media/" + m.id + "/thumb";
}
'@

# ---- 2. edits: each old text is a single line and must be found exactly once ----
$apiEdits = @(
    @{ find = 'import { checkContent } from "../files/sniff.ts";'; put = 'import { checkContent } from "../files/sniff.ts";
import { forgetThumb, makeThumb } from "../files/thumb.ts";' },
    @{ find = 'app.patch<{ Params: { id: string }; Body: { name: string } }>('; put = '// A small picture (320 px, WebP) for the grid. SVG, other kinds and broken pictures answer 415: the screen then shows
  // its own placeholder, or the file itself for SVG.
  app.get<{ Params: { id: string } }>("/media/:id/thumb", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const m = await media.findMedia(req.params.id);
    if (!m) return reply.status(404).send({ error: "File not found." });
    if (m.kind !== "image") return reply.status(415).send({ error: "No preview for this kind of file." });
    const out = await makeThumb(files, m.id);
    if (out === "missing") return reply.status(404).send({ error: "File not found." });
    if (!out) return reply.status(415).send({ error: "No preview for this picture." });
    return reply
      .header("content-type", "image/webp")
      .header("content-length", out.length)
      .header("cache-control", "private, max-age=86400")
      .header("content-security-policy", "sandbox; default-src ''none''")
      .send(out);
  });

  app.patch<{ Params: { id: string }; Body: { name: string } }>(' },
    @{ find = 'await files.remove(req.params.id);'; put = 'await files.remove(req.params.id);
    forgetThumb(req.params.id);' }
)

$admEdits = @(
    @{ find = 'import { MEDIA_PAGE_SIZE, mediaFilePath, mediaKeys, mediaPath, mediaUploadHeaders, uploadProblem, type MediaTab } from "@/lib/mediaApi";'; put = 'import { MEDIA_PAGE_SIZE, mediaFilePath, mediaKeys, mediaPath, mediaThumbPath, mediaUploadHeaders, uploadProblem, type MediaTab } from "@/lib/mediaApi";' },
    @{ find = 'function useFileUrl(id: string, on: boolean): string | null {'; put = 'function useFileUrl(path: string, on: boolean): string | null {' },
    @{ find = 'apiBlob(mediaFilePath(id))'; put = 'apiBlob(path)' },
    @{ find = '}, [id, on]);'; put = '}, [path, on]);' },
    @{ find = 'function Thumb({ m }: { m: Media }) {'; put = 'function Thumb({ m, full = false }: { m: Media; full?: boolean }) {' },
    @{ find = 'const url = useFileUrl(m.id, m.kind === "image");'; put = 'const url = useFileUrl(full ? mediaFilePath(m.id) : mediaThumbPath(m), m.kind === "image");' },
    @{ find = '<Thumb key={current.id} m={current} />'; put = '<Thumb key={current.id} m={current} full />' }
)

$progRow = '| 5 | Media Library thumbnails: GET /media/:id/thumb gives a small WebP picture (320 px) for the grid, made on first use and kept in memory | Done | change45 |'
$progNote = '- Thumbnails use the package sharp (a program part is installed with it; npm does this by itself). SVG and broken pictures have none (415). They are kept in memory only (300 pictures), so a restart makes them again.'

$routesPath = Join-Path $api 'src\media\routes.ts'
$progPath   = Join-Path $api 'PROGRESS.md'
$apiLibPath = Join-Path $adm 'src\lib\mediaApi.ts'
$compPath   = Join-Path $adm 'src\components\MediaLibraryApi.tsx'
foreach ($p in @($routesPath, $progPath, $apiLibPath, $compPath)) {
    if (-not (Test-Path -LiteralPath $p)) { Write-Host ('Missing file: ' + $p + '  (apply change43 and change44 first)') -ForegroundColor Red; exit 1 }
}

# Checks all pairs on a text. Returns the new text, or $null (and says why) when a line is not found exactly once.
function Apply-Pairs([string]$label, [string]$text, $pairs) {
    $out = $text
    foreach ($p in $pairs) {
        $n = Count-Of $out (Lf $p.find)
        if ($n -ne 1) {
            Write-Host ($label + ' does not look as expected. NOTHING was changed.') -ForegroundColor Red
            Write-Host ('  this line was found ' + $n + ' time(s) (need 1):') -ForegroundColor Yellow
            Write-Host ('    ' + ((Lf $p.find) -split "`n")[0]) -ForegroundColor Yellow
            return $null
        }
        $out = $out.Replace((Lf $p.find), (Lf $p.put))
    }
    return $out
}

$routes = Read-Lf $routesPath
$routesDone = $routes.text.Contains('makeThumb')
$routesNew = $routes.text
if (-not $routesDone) { $routesNew = Apply-Pairs 'src\media\routes.ts' $routes.text $apiEdits; if ($null -eq $routesNew) { exit 1 } }

$comp = Read-Lf $compPath
$compDone = $comp.text.Contains('mediaThumbPath')
$compNew = $comp.text
if (-not $compDone) { $compNew = Apply-Pairs 'MediaLibraryApi.tsx' $comp.text $admEdits; if ($null -eq $compNew) { exit 1 } }

$lib = Read-Lf $apiLibPath
$libDone = $lib.text.Contains('mediaThumbPath')
$libNew = $lib.text
if (-not $libDone) { $libNew = $lib.text.TrimEnd("`n") + "`n`n" + (Lf $admAppend).Trim("`n") + "`n" }

$prog = Read-Lf $progPath
$progDone = $prog.text.Contains('change45')
$progNew = $prog.text
$progOk = $true
if (-not $progDone) {
    # The table in PROGRESS.md may have been re-aligned by prettier (extra spaces), so the row is found with a pattern.
    $rowMatch = [regex]::Matches($progNew, '(?m)^\|\s*9\s*\|\s*Forgot-password by email')
    $noteAnchor = 'Tests: npm run check (typecheck + unit tests'
    if ($rowMatch.Count -eq 1 -and (Count-Of $progNew $noteAnchor) -eq 1) {
        $progNew = $progNew.Insert($rowMatch[0].Index, $progRow + "`n")
        $progNew = $progNew.Replace($noteAnchor, $progNote + "`n`n" + $noteAnchor)
    } else {
        $progOk = $false
        Write-Host 'PROGRESS.md has a different layout, so it will not be updated. Nothing else is affected.' -ForegroundColor Yellow
    }
}

# ---- 3. write ----
foreach ($rel in $apiFiles.Keys) {
    $t = Join-Path $api $rel
    $dir = Split-Path -Parent $t
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    Write-Text $t ((Lf $apiFiles[$rel]) + "`n") $false
    Write-Host ('  wrote api   ' + $rel) -ForegroundColor Green
}
foreach ($rel in $admFiles.Keys) {
    $t = Join-Path $adm $rel
    $dir = Split-Path -Parent $t
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    Write-Text $t ((Lf $admFiles[$rel]) + "`n") $false
    Write-Host ('  wrote admin ' + $rel) -ForegroundColor Green
}
if (-not $routesDone) { Write-Text $routesPath $routesNew $routes.crlf; Write-Host '  edited api   src\media\routes.ts' -ForegroundColor Green } else { Write-Host '  api routes.ts already changed' -ForegroundColor Yellow }
if (-not $progDone -and $progOk) { Write-Text $progPath $progNew $prog.crlf; Write-Host '  edited api   PROGRESS.md' -ForegroundColor Green }
if (-not $libDone)    { Write-Text $apiLibPath $libNew $lib.crlf; Write-Host '  edited admin src\lib\mediaApi.ts' -ForegroundColor Green } else { Write-Host '  admin mediaApi.ts already changed' -ForegroundColor Yellow }
if (-not $compDone)   { Write-Text $compPath $compNew $comp.crlf; Write-Host '  edited admin src\components\MediaLibraryApi.tsx' -ForegroundColor Green } else { Write-Host '  admin MediaLibraryApi.tsx already changed' -ForegroundColor Yellow }

# ---- 4. package + checks ----
Push-Location $api
try {
    $pkg = [IO.File]::ReadAllText((Join-Path $api 'package.json'))
    if ($pkg -notmatch '"sharp"') {
        Write-Host "`nInstalling sharp (picture resizer) ..." -ForegroundColor Cyan
        & npm install sharp
        if ($LASTEXITCODE -ne 0) { throw 'npm install sharp failed' }
    } else { Write-Host '  sharp is already in package.json' -ForegroundColor Yellow }
    Write-Host "`nBackend: npm run check ..." -ForegroundColor Cyan
    & npm run check
    if ($LASTEXITCODE -ne 0) { throw 'backend npm run check failed' }
}
finally { Pop-Location }
Push-Location $adm
try {
    Write-Host "`nAdmin: typecheck and tests ..." -ForegroundColor Cyan
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw 'admin typecheck failed' }
    & npm test
    if ($LASTEXITCODE -ne 0) { throw 'admin tests failed' }
}
finally { Pop-Location }

Write-Host "`nDone. The Media Library grid now loads small pictures." -ForegroundColor Green
Write-Host 'Restart saleproof-api (npm run dev) so the new route is loaded, then open /media-library in the admin.' -ForegroundColor Cyan