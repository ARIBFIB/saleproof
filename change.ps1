# change3.ps1 - Step 3: client shows the published Downloads from the API
#
# What it changes (Frontend\saleproof-client only):
#   src\lib\publicDownloads.ts : new. Reads GET /public/downloads and checks every item
#                                (a file gets the API address in front of its link, a web link stays as it is, unsafe links are dropped)
#   src\lib\data.ts            : loadSite() also loads the downloads from the API when SALEPROOF_API_URL is set.
#                                If the API cannot be reached, the downloads in data\site-data.json are used, as before.
#   tests\publicDownloads.test.mjs : 3 new tests
#   .env.example               : SALEPROOF_PUBLIC_API_URL (only needed on a real server, see the note in the file)
# The Downloads page and the Downloads link in the header need no change: they already read site.downloads.
# The Downloads page switch in Feature Toggles is respected (the API sends an empty list when it is off).
#
# Needs change1.ps1 and change2.ps1 applied first. No backup files. Safe to run twice.
# If a file does not look as expected, NOTHING is changed.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change3.ps1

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
$client = Join-Path $root 'Frontend\saleproof-client'

function Read-Lf([string]$path) {
    if (-not (Test-Path -LiteralPath $path)) { throw ('File not found: ' + $path) }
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

$dlCode = @'
import type { DownloadItem } from "@/lib/types";

// Published downloads from the SaleProof API (GET /public/downloads).
// The API already hides items that are not published or switched off, and returns nothing when the Downloads page is
// switched off in Feature Toggles. A file item has a url like /public/downloads/<id>/file (served by the API itself);
// a link item has its own web address.
//   base       - where the server reaches the API (SALEPROOF_API_URL)
//   publicBase - where a visitor's browser reaches the API (SALEPROOF_PUBLIC_API_URL, same as base when not set)

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const FILE_PREFIX = "/public/downloads/";

export function toDownloads(body: unknown, publicBase: string): DownloadItem[] {
  const list = isObj(body) && Array.isArray(body.items) ? body.items : [];
  const out: DownloadItem[] = [];
  for (const d of list) {
    if (!isObj(d) || !str(d.id) || !str(d.title)) continue;
    const url = str(d.url);
    const isFile = url.startsWith(FILE_PREFIX);
    const href = isFile ? publicBase + url : url;
    if (!/^https?:\/\/\S+$/i.test(href)) continue;
    out.push({
      id: str(d.id),
      title: str(d.title),
      desc: str(d.desc),
      version: str(d.version),
      platform: str(d.platform),
      size: typeof d.size === "number" && Number.isFinite(d.size) ? d.size : 0,
      fileName: "",
      href,
      external: !isFile,
    });
  }
  return out;
}

// null when the API cannot be reached or answers with an error (the caller then keeps the exported file).
export async function fetchPublicDownloads(base: string, publicBase: string = base, doFetch: Fetcher = fetch, timeoutMs = 4000): Promise<DownloadItem[] | null> {
  try {
    const r = await doFetch(base + "/public/downloads", { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), next: { revalidate: 30 } } as RequestInit);
    if (!r.ok) return null;
    const body: unknown = await r.json();
    if (!isObj(body)) return null;
    return toDownloads(body, publicBase);
  } catch {
    return null;
  }
}
'@

$dlTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicDownloads, toDownloads } from "../src/lib/publicDownloads.ts";

const body = {
  count: 3,
  items: [
    { id: "d1", title: "Desktop app", desc: "For Windows", version: "1.2", platform: "windows", size: 5242880, url: "/public/downloads/d1/file", publishedAt: null },
    { id: "d2", title: "Play Store", desc: "", version: "", platform: "android", size: 0, url: "https://play.google.com/store/apps/details?id=x", publishedAt: null },
    { id: "d3", title: "Bad link", desc: "", version: "", platform: "other", size: 0, url: "javascript:alert(1)", publishedAt: null },
  ],
};
const okFetch = (b, status = 200, seen = []) => async (url) => {
  seen.push(url);
  return new Response(JSON.stringify(b), { status });
};

test("files get the public API address, links stay as they are, bad links are dropped", async () => {
  const seen = [];
  const list = await fetchPublicDownloads("http://api:4000", "https://api.example.com", okFetch(body, 200, seen));
  assert.equal(seen[0], "http://api:4000/public/downloads");
  assert.equal(list.length, 2);
  assert.equal(list[0].href, "https://api.example.com/public/downloads/d1/file");
  assert.equal(list[0].external, false);
  assert.equal(list[0].size, 5242880);
  assert.equal(list[1].href, "https://play.google.com/store/apps/details?id=x");
  assert.equal(list[1].external, true);
});

test("public address defaults to the server address", async () => {
  const list = await fetchPublicDownloads("http://localhost:4000", undefined, okFetch(body));
  assert.equal(list[0].href, "http://localhost:4000/public/downloads/d1/file");
});

test("an empty list is a real answer, an error is null", async () => {
  assert.deepEqual(await fetchPublicDownloads("http://api", "http://api", okFetch({ items: [], count: 0 })), []);
  assert.equal(await fetchPublicDownloads("http://api", "http://api", okFetch({}, 500)), null);
  assert.equal(await fetchPublicDownloads("http://api", "http://api", okFetch([1])), null);
  assert.equal(await fetchPublicDownloads("http://api", "http://api", async () => { throw new Error("ECONNREFUSED"); }), null);
  assert.deepEqual(toDownloads({ items: "no" }, "http://api"), []);
});
'@

$envBlock = @'
# Address of the API as a visitor's browser sees it (used for file download links). Leave it out when it is the same as SALEPROOF_API_URL.
# Needed on a real server, where SALEPROOF_API_URL may be a private address. Example: https://api.getsaleproof.com
# SALEPROOF_PUBLIC_API_URL=
'@

# ---- 1. read and check BEFORE writing anything ----
$dataPath = Join-Path $client 'src\lib\data.ts'
$data = Read-Lf $dataPath
$t = $data.text

$impOld  = 'import { fetchPublicShop, fetchPublicSite } from "@/lib/publicApi";'
$apiOld  = 'const API = (process.env.SALEPROOF_API_URL ?? "").trim().replace(/\/+$/, "");'
$loadOld = '  const live = await fetchPublicSite(API, shopId);' + "`n" + '  return live ? { ...file, settings: live.settings, ads: live.ads } : file;'

$doData = -not $t.Contains('fetchPublicDownloads')
if ($doData) {
    if (-not $t.Contains('fetchPublicSite')) { throw 'data.ts does not have step 2 yet. Run change2.ps1 first. NOTHING was changed.' }
    if ((Count-Of $t $impOld) -ne 1 -or (Count-Of $t $apiOld) -ne 1 -or (Count-Of $t $loadOld) -ne 1) { throw 'data.ts does not look as expected. NOTHING was changed.' }
}

# ---- 2. write ----
Write-Text (Join-Path $client 'src\lib\publicDownloads.ts') ($dlCode + "`n") $false
Write-Host '  src\lib\publicDownloads.ts written'

if ($doData) {
    $apiNew = $apiOld + "`n" +
        '// Where a visitor''s browser reaches the API (file download links). Same as SALEPROOF_API_URL unless set.' + "`n" +
        'const PUBLIC_API = (process.env.SALEPROOF_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "") || API;'
    $loadNew = '  const [live, downloads] = await Promise.all([fetchPublicSite(API, shopId), fetchPublicDownloads(API, PUBLIC_API)]);' + "`n" +
        '  const site = live ? { ...file, settings: live.settings, ads: live.ads } : file;' + "`n" +
        '  return downloads ? { ...site, downloads } : site;'
    $t = $t.Replace($impOld, $impOld + "`n" + 'import { fetchPublicDownloads } from "@/lib/publicDownloads";')
    $t = $t.Replace($apiOld, $apiNew).Replace($loadOld, $loadNew)
    $t = $t.Replace('// The shop list and downloads still come from the exported file.', '// The shop list still comes from the exported file.')
    Write-Text $dataPath $t $data.crlf
    Write-Host '  src\lib\data.ts: downloads now come from the API'
} else { Write-Host '  data.ts already has it (skipped)' }

Write-Text (Join-Path $client 'tests\publicDownloads.test.mjs') ($dlTest + "`n") $false
Write-Host '  tests\publicDownloads.test.mjs written'

$envExample = Join-Path $client '.env.example'
if (Test-Path -LiteralPath $envExample) {
    $e = Read-Lf $envExample
    if (-not $e.text.Contains('SALEPROOF_PUBLIC_API_URL')) {
        Write-Text $envExample ($e.text.TrimEnd("`n") + "`n" + $envBlock + "`n") $e.crlf
        Write-Host '  .env.example updated'
    }
}

Write-Host ''
Write-Host 'Done.' -ForegroundColor Green
Write-Host 'Check:  cd Frontend\saleproof-client ; npm run check'
Write-Host 'Try it: admin -> Downloads Manager -> add a file or link -> Publish Center -> publish -> open http://localhost:3002/downloads'