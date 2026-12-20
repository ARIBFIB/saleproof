// Small pure helpers for the Overview screen in api mode. No imports, so they can be unit tested with `node --test`.

export type ShopStatus = "live" | "pending" | "paused";
export type Counts = { live: number; pending: number; paused: number };

// GET /overview. A part is missing when its module is not connected on the server.
export type OverviewRes = {
  shops?: Counts;
  datasets?: { total: number; published: number; drafts: number; records: number; formats: number };
  media?: { total: number; images: number; docs: number; other: number; bytes: number };
  downloads?: { total: number; published: number; drafts: number; active: number; bytes: number };
  waitingToPublish?: number;
};

// One row of GET /shops (only the fields this screen uses).
export type ApiShop = {
  id: string;
  name: string;
  city: string;
  sub: string;
  status: ShopStatus;
  created: string;
  createdAt: string | null;
  icon?: string;
};

export type Series = { labels: string[]; values: number[] };
export type AdLite = { active: boolean; start: string; end: string };

export const OVERVIEW_PATH = "/overview";
export const ADS_PATH = "/ads";
// The newest 100 shops are enough for "Latest Shops" and the growth charts (the totals come from /overview).
export const OVERVIEW_SHOPS_PATH = "/shops?page=1&limit=100&sort=-createdAt";
export const OVERVIEW_HISTORY_PATH = "/publish/history?limit=20";

export function shopTotal(c: Counts | undefined): number {
  return c ? c.live + c.pending + c.paused : 0;
}

// "2026-01-05T10:00:00.000Z" -> "05 Jan 2026" (same style as the rest of the admin).
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

type Bucket = { label: string; start: number; end: number };

export function monthBuckets(n: number, now: Date): Bucket[] {
  const out: Bucket[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    out.push({ label: s.toLocaleDateString("en-GB", { month: "short" }), start: s.getTime(), end: e.getTime() });
  }
  return out;
}

function timeOf(s: ApiShop): number | null {
  if (!s.createdAt) return null;
  const t = Date.parse(s.createdAt);
  return Number.isNaN(t) ? null : t;
}

// New shops per month.
export function growthSeries(shops: ApiShop[], n: number, now: Date): Series {
  const b = monthBuckets(n, now);
  const times = shops.map(timeOf);
  return {
    labels: b.map((x) => x.label),
    values: b.map((x) => times.filter((t) => t !== null && t >= x.start && t < x.end).length),
  };
}

// Live shops that existed by the end of each month. liveTotal is the real number of live shops (from /overview),
// so live shops older than the list we fetched still count in every month.
export function liveCurve(shops: ApiShop[], n: number, now: Date, liveTotal: number): number[] {
  const live = shops.filter((s) => s.status === "live");
  const older = Math.max(0, liveTotal - live.length);
  const times = live.map(timeOf);
  return monthBuckets(n, now).map((x) => older + times.filter((t) => t === null || t < x.end).length);
}

export function newThisMonth(shops: ApiShop[], now: Date): number {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return shops.map(timeOf).filter((t) => t !== null && t >= start).length;
}

// An ad is live when it is switched on and today is inside its dates (empty date = no limit).
export function adsCounts(ads: AdLite[], today: string): { live: number; total: number } {
  const live = ads.filter((a) => a.active && !(a.start && a.start > today) && !(a.end && a.end < today)).length;
  return { live, total: ads.length };
}