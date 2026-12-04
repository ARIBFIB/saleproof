import type { Ad, AdSlot, SiteData } from "@/lib/types";

// Picks one running ad for a shop and slot (active, inside its dates, aimed at this shop).
export function pickAd(site: SiteData, shopId: string, slot: AdSlot): Ad | null {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date()); // YYYY-MM-DD
  const list = (site.ads ?? []).filter(
    (a) =>
      a.active &&
      a.slot === slot &&
      (a.target.length === 0 || a.target.includes(shopId)) &&
      (!a.start || a.start <= today) &&
      (!a.end || a.end >= today) &&
      /^https?:\/\//i.test(a.link)
  );
  if (list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}