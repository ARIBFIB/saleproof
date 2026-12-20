// Small pure helpers for the Subdomain Manager in api mode. No imports, so they can be unit tested with `node --test`.

export const SHOPS_PAGE_SIZE = 20;
export type ShopsTab = "All" | "Live" | "Pending" | "Paused";

// GET /shops?page=..&limit=..&sort=-createdAt[&search=..][&status=..]
export function shopsPath(page: number, search: string, tab: ShopsTab, limit = SHOPS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (tab !== "All") p.set("status", tab.toLowerCase());
  return "/shops?" + p.toString();
}

// GET /shops/check-sub?sub=..[&exceptId=..] (exceptId = the shop being edited, so its own name is not "taken")
export function checkSubPath(sub: string, exceptId: string | null): string {
  const p = new URLSearchParams({ sub: sub.trim().toLowerCase() });
  if (exceptId) p.set("exceptId", exceptId);
  return "/shops/check-sub?" + p.toString();
}

// The backend keeps "no city" as an empty text; the screen shows "-".
export function cityForApi(city: string): string {
  const c = city.trim();
  return c === "-" ? "" : c;
}