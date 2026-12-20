import { cache } from "react";
import { promises as fs } from "fs";
import path from "path";
import type { Dataset, Shop, SiteData } from "@/lib/types";
import { fetchPublicShop, fetchPublicSite } from "@/lib/publicApi";
import { fetchPublicDownloads } from "@/lib/publicDownloads";

const EMPTY: SiteData = { generated: "", baseDomain: "getsaleproof.com", shops: [], datasets: {}, assign: {} };

// Reads data/site-data.json (exported from the admin: Subdomain Manager > Export site data).
// When the backend is ready, replace this one function with a fetch to the API.
const FILE = path.join(process.cwd(), "data", "site-data.json");

// The parsed file is kept in memory and reused until the file changes (size or modified time).
// Nothing in the app changes this object, so sharing it between requests is safe.
let memo: { stamp: string; site: SiteData } | null = null;

async function readSite(): Promise<SiteData> {
  try {
    const st = await fs.stat(FILE);
    const stamp = st.mtimeMs + ":" + st.size;
    if (memo && memo.stamp === stamp) return memo.site;
    const raw = await fs.readFile(FILE, "utf8");
    const d = JSON.parse(raw) as SiteData;
    if (d && Array.isArray(d.shops) && d.datasets && d.assign) {
      memo = { stamp, site: d };
      return d;
    }
  } catch {
    /* missing or broken file: show an empty site list */
  }
  return EMPTY;
}

// cache(): inside one page request, all calls share one result.
// The shop list still comes from the exported file. When the API is set, the theme, texts, switches and ads
// are the published ones from the API (and replace the ones in the file). Pass the shop id to get ads aimed at that shop.
export const loadSite = cache(async (shopId?: string): Promise<SiteData> => {
  const file = await readSite();
  if (!API) return file;
  const [live, downloads] = await Promise.all([fetchPublicSite(API, shopId), fetchPublicDownloads(API, PUBLIC_API)]);
  const site = live ? { ...file, settings: live.settings, ads: live.ads } : file;
  return downloads ? { ...site, downloads } : site;
});

export type Found = { shop: Shop; dataset: Dataset | null };

// Live shops and their published data come from the API when SALEPROOF_API_URL is set.
// A 404 from the API means there is no such live shop. If the API cannot be reached, the exported file is used instead.
const API = (process.env.SALEPROOF_API_URL ?? "").trim().replace(/\/+$/, "");
// Where a visitor's browser reaches the API (file download links). Same as SALEPROOF_API_URL unless set.
const PUBLIC_API = (process.env.SALEPROOF_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "") || API;

export const findShop = cache(async (sub: string): Promise<Found | null> => {
  if (API) {
    const r = await fetchPublicShop(API, sub);
    if (r.state === "found") return r.found;
    if (r.state === "missing") return null;
  }
  return findShopInFile(sub);
});

async function findShopInFile(sub: string): Promise<Found | null> {
  const site = await loadSite();
  const shop = site.shops.find((s) => s.sub === sub);
  if (!shop) return null;
  const id = site.assign[shop.id];
  const dataset = id ? (site.datasets[id] ?? null) : null;
  return { shop, dataset };
}
