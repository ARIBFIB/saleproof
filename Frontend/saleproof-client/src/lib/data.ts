import { cache } from "react";
import { promises as fs } from "fs";
import path from "path";
import type { Dataset, Shop, SiteData } from "@/lib/types";

const EMPTY: SiteData = { generated: "", baseDomain: "getsaleproof.com", shops: [], datasets: {}, assign: {} };

// Reads public/site-data.json (exported from the admin: Subdomain Manager > Export site data).
// When the backend is ready, replace this one function with a fetch to the API.
const FILE = path.join(process.cwd(), "public", "site-data.json");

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
export const loadSite = cache(readSite);

export type Found = { shop: Shop; dataset: Dataset | null };

export async function findShop(sub: string): Promise<Found | null> {
  const site = await loadSite();
  const shop = site.shops.find((s) => s.sub === sub);
  if (!shop) return null;
  const id = site.assign[shop.id];
  const dataset = id ? site.datasets[id] ?? null : null;
  return { shop, dataset };
}