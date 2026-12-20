# change2.ps1 - Step 2: client shows the published theme, texts, switches and ads from the API
#
# What it changes (Frontend\saleproof-client only):
#   src\lib\publicApi.ts   : new fetchPublicSite() reads GET /public/site (theme, content, features, ads) and checks every value
#   src\lib\data.ts        : loadSite(shopId?) - when SALEPROOF_API_URL is set, theme / texts / switches / ads are the
#                            PUBLISHED ones from the API (they replace the ones in data\site-data.json).
#                            If the API cannot be reached, the old file values are used, as before.
#                            The shop list and the downloads list still come from the file (next steps).
#   ShopFrame + shop / item / cart / form pages : loadSite(shop.id), so ads aimed at one shop show on that shop
#   tests\publicSite.test.mjs : 4 new tests (npm test in saleproof-client)
#
# What you will see: change a text, color, switch or ad in the admin -> Publish Center -> publish -> the shop page shows it
# (the API keeps answers for 30 seconds, so wait a little or refresh).
#
# No backup files are made. Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run from the Code2 folder:  powershell -ExecutionPolicy Bypass -File .\change2.ps1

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

$siteCode = @'
// ---------------------------------------------------------------------------
// Site settings (theme, texts, switches, ads) from GET /public/site[?shop=<id>].
// Only published (live) values come back. The API already hides ads that are paused, out of date,
// aimed at another shop, or whose slot is switched off in Feature Toggles.
// ---------------------------------------------------------------------------

export type LiveSite = { settings: Settings; ads: Ad[] };

const AD_SLOTS: readonly string[] = ["top", "inline", "detail"];

export function toSettings(body: unknown): Settings {
  const b = isObj(body) ? body : {};
  const settings: Settings = {};
  if (isObj(b.theme)) {
    const t = b.theme;
    const theme: Partial<ThemeCfg> = {};
    if (typeof t.primary === "string") theme.primary = t.primary;
    if (typeof t.radius === "number") theme.radius = t.radius;
    if (t.font === "sans" || t.font === "serif" || t.font === "mono") theme.font = t.font;
    if (t.mode === "light" || t.mode === "dark" || t.mode === "system") theme.mode = t.mode;
    if (typeof t.logo === "string" || t.logo === null) theme.logo = t.logo;
    settings.theme = theme;
  }
  if (isObj(b.content)) {
    const content: Record<string, { en: string; ur: string }> = {};
    for (const [k, v] of Object.entries(b.content)) if (isObj(v) && typeof v.en === "string" && typeof v.ur === "string") content[k] = { en: v.en, ur: v.ur };
    settings.content = content;
  }
  if (isObj(b.features)) {
    const features: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(b.features)) if (typeof v === "boolean") features[k] = v;
    settings.features = features;
  }
  return settings;
}

export function toAds(body: unknown): Ad[] {
  const list = isObj(body) && Array.isArray(body.ads) ? body.ads : [];
  const out: Ad[] = [];
  for (const a of list) {
    if (!isObj(a) || typeof a.slot !== "string" || !AD_SLOTS.includes(a.slot) || !str(a.id)) continue;
    out.push({ id: str(a.id), title: str(a.title), text: str(a.text), image: str(a.image), link: str(a.link), slot: a.slot as AdSlot, target: [], start: "", end: "", active: true });
  }
  return out;
}

// null when the API cannot be reached or answers with an error (the caller then keeps the exported file).
export async function fetchPublicSite(base: string, shopId?: string, doFetch: Fetcher = fetch, timeoutMs = 4000): Promise<LiveSite | null> {
  const query = shopId && /^[A-Za-z0-9_-]{1,40}$/.test(shopId) ? "?shop=" + encodeURIComponent(shopId) : "";
  try {
    const r = await doFetch(base + "/public/site" + query, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), next: { revalidate: 30 } } as RequestInit);
    if (!r.ok) return null;
    const body: unknown = await r.json();
    if (!isObj(body)) return null;
    return { settings: toSettings(body), ads: toAds(body) };
  } catch {
    return null;
  }
}
'@

$siteTest = @'
import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicSite, toAds, toSettings } from "../src/lib/publicApi.ts";
import { feature, themeAttrs } from "../src/lib/settings.ts";
import { pickAd } from "../src/lib/ads.ts";

const live = {
  content: { "nav.home": { en: "Home", ur: "ہوم" }, bad: { en: 1 } },
  theme: { primary: "#112233", radius: 8, font: "serif", mode: "dark", logo: null },
  features: { dark: true, urdu: false, "ad-top": true, junk: "yes" },
  ads: [
    { id: "a1", title: "Sale", text: "50% off", image: "", link: "https://example.com", slot: "top" },
    { id: "a2", title: "Odd", text: "", image: "", link: "https://example.com", slot: "sidebar" },
  ],
  updatedAt: null,
};
const okFetch = (body, status = 200, seen = []) => async (url) => {
  seen.push(url);
  return new Response(JSON.stringify(body), { status });
};

test("site settings are read and checked", async () => {
  const seen = [];
  const r = await fetchPublicSite("http://api", "shop_1", okFetch(live, 200, seen));
  assert.equal(seen[0], "http://api/public/site?shop=shop_1");
  assert.deepEqual(r.settings.theme, { primary: "#112233", radius: 8, font: "serif", mode: "dark", logo: null });
  assert.deepEqual(r.settings.content, { "nav.home": { en: "Home", ur: "ہوم" } });
  assert.deepEqual(r.settings.features, { dark: true, urdu: false, "ad-top": true });
  assert.equal(r.ads.length, 1);
  assert.equal(r.ads[0].slot, "top");
});

test("the client helpers work on the API values", async () => {
  const r = await fetchPublicSite("http://api", undefined, okFetch(live));
  const site = { generated: "", baseDomain: "x", shops: [], datasets: {}, assign: {}, settings: r.settings, ads: r.ads };
  assert.equal(feature(site, "urdu", true), false);
  assert.equal(site.settings.content["nav.home"].en, "Home");
  assert.equal(themeAttrs(site).vars["--brand"], "#112233");
  assert.equal(themeAttrs(site).dataTheme, "dark");
  assert.equal(pickAd(site, "shop_1", "top").id, "a1");
  assert.equal(pickAd(site, "shop_1", "inline"), null);
});

test("no shop id means no query; a bad id is not sent", async () => {
  const seen = [];
  await fetchPublicSite("http://api", undefined, okFetch(live, 200, seen));
  await fetchPublicSite("http://api", "bad id/..", okFetch(live, 200, seen));
  assert.deepEqual(seen, ["http://api/public/site", "http://api/public/site"]);
});

test("errors and odd answers give null or empty values, never a crash", async () => {
  assert.equal(await fetchPublicSite("http://api", "s1", okFetch({}, 500)), null);
  assert.equal(await fetchPublicSite("http://api", "s1", okFetch([1, 2])), null);
  assert.equal(await fetchPublicSite("http://api", "s1", async () => { throw new Error("ECONNREFUSED"); }), null);
  assert.deepEqual(toSettings(null), {});
  assert.deepEqual(toAds({ ads: "no" }), []);
  assert.equal(toSettings({ theme: null }).theme, undefined);
});
'@

$loadNew = @'
// The shop list and downloads still come from the exported file. When the API is set, the theme, texts, switches and ads
// are the published ones from the API (and replace the ones in the file). Pass the shop id to get ads aimed at that shop.
export const loadSite = cache(async (shopId?: string): Promise<SiteData> => {
  const file = await readSite();
  if (!API) return file;
  const live = await fetchPublicSite(API, shopId);
  return live ? { ...file, settings: live.settings, ads: live.ads } : file;
});
'@

# ---- 1. read everything and check it BEFORE writing anything ----
$apiPath  = Join-Path $client 'src\lib\publicApi.ts'
$dataPath = Join-Path $client 'src\lib\data.ts'
$api  = Read-Lf $apiPath
$data = Read-Lf $dataPath

$typesOld = 'import type { Dataset, Layout, Row, Shop } from "@/lib/types";'
$typesNew = 'import type { Ad, AdSlot, Dataset, Layout, Row, Settings, Shop, ThemeCfg } from "@/lib/types";'
$impOld   = 'import { fetchPublicShop } from "@/lib/publicApi";'
$impNew   = 'import { fetchPublicShop, fetchPublicSite } from "@/lib/publicApi";'
$loadOld  = 'export const loadSite = cache(readSite);'

$doApi = -not $api.text.Contains('fetchPublicSite')
if ($doApi -and (Count-Of $api.text $typesOld) -ne 1) { throw 'publicApi.ts does not look as expected (run change1.ps1 first). NOTHING was changed.' }
$doData = -not $data.text.Contains('fetchPublicSite')
if ($doData -and ((Count-Of $data.text $impOld) -ne 1 -or (Count-Of $data.text $loadOld) -ne 1)) { throw 'data.ts does not look as expected (run change1.ps1 first). NOTHING was changed.' }

$pageFiles = @(
    'src\components\ShopFrame.tsx',
    'src\app\s\[sub]\page.tsx',
    'src\app\s\[sub]\item\[i]\page.tsx',
    'src\app\s\[sub]\cart\page.tsx',
    'src\app\s\[sub]\form\[slug]\page.tsx'
)
$callOld = 'const site = await loadSite();'
$callNew = 'const site = await loadSite(shop.id);'
$pages = @()
foreach ($rel in $pageFiles) {
    $p = Join-Path $client $rel
    $f = Read-Lf $p
    if ($f.text.Contains($callNew)) { continue }
    if ((Count-Of $f.text $callOld) -ne 1) { throw ($rel + ' does not look as expected. NOTHING was changed.') }
    $pages += @{ path = $p; rel = $rel; file = $f }
}

# ---- 2. write ----
if ($doApi) {
    $t = $api.text.Replace($typesOld, $typesNew).TrimEnd("`n") + "`n" + $siteCode + "`n"
    Write-Text $apiPath $t $api.crlf
    Write-Host '  src\lib\publicApi.ts: site settings reader added'
} else { Write-Host '  publicApi.ts already has it (skipped)' }

if ($doData) {
    $t = $data.text.Replace($impOld, $impNew).Replace($loadOld, $loadNew)
    Write-Text $dataPath $t $data.crlf
    Write-Host '  src\lib\data.ts: loadSite(shopId) now reads the API'
} else { Write-Host '  data.ts already has it (skipped)' }

foreach ($pg in $pages) {
    Write-Text $pg.path ($pg.file.text.Replace($callOld, $callNew)) $pg.file.crlf
    Write-Host ('  ' + $pg.rel + ': loadSite(shop.id)')
}

Write-Text (Join-Path $client 'tests\publicSite.test.mjs') ($siteTest + "`n") $false
Write-Host '  tests\publicSite.test.mjs written'

Write-Host ''
Write-Host 'Done.' -ForegroundColor Green
Write-Host 'Check:  cd Frontend\saleproof-client ; npm run check'
Write-Host 'Try it: .\run-all.ps1 -> admin: change a color or text -> Publish Center -> publish -> open http://localhost:3002/s/<shop-sub>'