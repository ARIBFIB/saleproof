import type { Ad, AdSlot, Dataset, DatasetOptions, Layout, Row, Settings, Shop, ThemeCfg } from "@/lib/types";

// Reads one shop and its published data from the SaleProof API (GET /public/shops/:sub and /public/shops/:sub/data).
// The API only answers for LIVE shops and PUBLISHED data, so whatever it returns is safe to show.
//   found   - the shop is live (dataset is null when it has no published data yet)
//   missing - the API says there is no such live shop (404)
//   down    - the API could not be reached or gave an error; the caller may use another source

export type PublicShop = { shop: Shop; dataset: Dataset | null };
export type PublicResult = { state: "found"; found: PublicShop } | { state: "missing" } | { state: "down" };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const LAYOUTS: readonly string[] = [
  "cards",
  "store",
  "blog",
  "jobs",
  "contacts",
  "property",
  "menu",
  "events",
  "services",
  "courses",
  "gallery",
  "custom",
  "table",
];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function toShop(body: unknown): Shop | null {
  const s = isObj(body) && isObj(body.shop) ? body.shop : null;
  if (!s || !str(s.id) || !str(s.sub)) return null;
  return { id: str(s.id), name: str(s.name), city: str(s.city), sub: str(s.sub), status: "live" };
}

// Display options of a "custom" data set. A missing or broken value gives the default (a plain list).
export function toOptions(v: unknown): DatasetOptions {
  const o = isObj(v) ? v : {};
  const view = o.view === "grid" || o.view === "list" || o.view === "table" ? o.view : "list";
  const button = typeof o.button === "string" ? o.button.trim().slice(0, 30) : "";
  return button ? { view, button } : { view };
}

export function toDataset(body: unknown, shopId: string): Dataset | null {
  const d = isObj(body) && isObj(body.dataset) ? body.dataset : null;
  // An unknown layout would break the page, so such a data set is treated as "not ready".
  if (!d || typeof d.layout !== "string" || !LAYOUTS.includes(d.layout) || !Array.isArray(d.rows)) return null;
  const map: Record<string, string> = {};
  if (isObj(d.map)) for (const [k, v] of Object.entries(d.map)) if (typeof v === "string") map[k] = v;
  const options = d.layout === "custom" ? toOptions(d.options) : undefined;
  return {
    id: "api-" + shopId,
    name: str(d.name),
    layout: d.layout as Layout,
    map,
    ...(options ? { options } : {}),
    rows: d.rows.filter(isObj) as Row[],
    published: true,
  };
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
    out.push({
      id: str(a.id),
      title: str(a.title),
      text: str(a.text),
      image: str(a.image),
      link: str(a.link),
      slot: a.slot as AdSlot,
      target: [],
      start: "",
      end: "",
      active: true,
    });
  }
  return out;
}

// null when the API cannot be reached or answers with an error (the caller then keeps the exported file).
export async function fetchPublicSite(base: string, shopId?: string, doFetch: Fetcher = fetch, timeoutMs = 4000): Promise<LiveSite | null> {
  const query = shopId && /^[A-Za-z0-9_-]{1,40}$/.test(shopId) ? "?shop=" + encodeURIComponent(shopId) : "";
  try {
    const r = await doFetch(base + "/public/site" + query, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 30 },
    } as RequestInit);
    if (!r.ok) return null;
    const body: unknown = await r.json();
    if (!isObj(body)) return null;
    return { settings: toSettings(body), ads: toAds(body) };
  } catch {
    return null;
  }
}
