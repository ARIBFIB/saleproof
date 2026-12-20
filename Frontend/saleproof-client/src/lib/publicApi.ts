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
