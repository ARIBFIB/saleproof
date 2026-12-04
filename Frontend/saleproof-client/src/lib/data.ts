import { promises as fs } from "fs";
import path from "path";
import type { Dataset, Shop, SiteData } from "@/lib/types";

const EMPTY: SiteData = { generated: "", baseDomain: "getsaleproof.com", shops: [], datasets: {}, assign: {} };

// Reads public/site-data.json (exported from the admin: Subdomain Manager > Export site data).
// When the backend is ready, replace this one function with a fetch to the API.
export async function loadSite(): Promise<SiteData> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), "public", "site-data.json"), "utf8");
    const d = JSON.parse(raw) as SiteData;
    if (d && Array.isArray(d.shops) && d.datasets && d.assign) return d;
  } catch {
    /* missing or broken file: show an empty site list */
  }
  return EMPTY;
}

export type Found = { shop: Shop; dataset: Dataset | null };

export async function findShop(sub: string): Promise<Found | null> {
  const site = await loadSite();
  const shop = site.shops.find((s) => s.sub === sub);
  if (!shop) return null;
  const id = site.assign[shop.id];
  const dataset = id ? site.datasets[id] ?? null : null;
  return { shop, dataset };
}