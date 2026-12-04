import type { IconName } from "@/components/Icon";
import { adState, loadAds } from "@/lib/ads";
import { loadDownloads } from "@/lib/downloads";
import { loadMedia } from "@/lib/media";
import { loadPending, loadStore, type Release } from "@/lib/releases";
import { loadShops, type Shop } from "@/lib/shops";

// Everything the Overview page shows, worked out from the data saved in this browser.
// Replace with one api() call (src/lib/api.ts) when the backend is ready.

export type Series = { labels: string[]; values: number[] };
export type ActivityStatus = "published" | "draft" | "review";
export type ActivityItem = { id: string; icon: IconName; title: string; meta: string; status: ActivityStatus; when: number };

export type Overview = {
  totalShops: number;
  liveShops: number;
  newShopsThisMonth: number;
  mediaCount: number;
  adsLive: number;
  adsTotal: number;
  downloadsLive: number;
  downloadsTotal: number;
  newMediaThisWeek: number;
  pendingCount: number;
  growth6: Series;
  growth12: Series;
  live6: number[];
  live12: number[];
  latestShops: Shop[];
  activity: ActivityItem[];
  releases: Release[];
  liveVersion: string;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// "12 Sep 2026" -> time in ms, or null when the label cannot be read.
export function parseLabel(label: string): number | null {
  const m = /(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})/.exec(label);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[2].toLowerCase());
  if (mi < 0) return null;
  return new Date(Number(m[3]), mi, Number(m[1])).getTime();
}

type Bucket = { label: string; start: number; end: number };

function lastMonths(n: number, now: Date): Bucket[] {
  const out: Bucket[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    out.push({ label: s.toLocaleDateString("en-GB", { month: "short" }), start: s.getTime(), end: e.getTime() });
  }
  return out;
}

function growth(shops: Shop[], n: number, now: Date): Series {
  const b = lastMonths(n, now);
  const times = shops.map((s) => parseLabel(s.created));
  return {
    labels: b.map((x) => x.label),
    values: b.map((x) => times.filter((t) => t !== null && t >= x.start && t < x.end).length),
  };
}

// Live shops that existed by the end of each month (shops with an unreadable date count as old).
function liveCurve(shops: Shop[], n: number, now: Date): number[] {
  const times = shops.filter((s) => s.status === "live").map((s) => parseLabel(s.created));
  return lastMonths(n, now).map((x) => times.filter((t) => t === null || t < x.end).length);
}

export function loadOverview(): Overview {
  const now = new Date();
  const shops = loadShops();
  const media = loadMedia();
  const pending = loadPending();
  const store = loadStore();

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  const activity: ActivityItem[] = [];
  pending.forEach((p, i) =>
    activity.push({ id: "p-" + p.id, icon: p.icon, title: p.title, meta: p.meta + " - waiting to publish", status: "draft", when: now.getTime() - i }),
  );
  store.list.slice(0, 3).forEach((r) =>
    activity.push({
      id: "r-" + r.version,
      icon: "upload",
      title: r.version + " published",
      meta: "Publish Center - " + r.scope + " - " + r.date,
      status: "published",
      when: parseLabel(r.date) ?? 0,
    }),
  );
  shops.slice(0, 3).forEach((s) =>
    activity.push({
      id: "s-" + s.id,
      icon: "globe",
      title: s.sub + " subdomain added",
      meta: "Subdomain Manager - " + s.created,
      status: s.status === "live" ? "published" : s.status === "pending" ? "review" : "draft",
      when: parseLabel(s.created) ?? 0,
    }),
  );
  media.slice(0, 2).forEach((m) =>
    activity.push({
      id: "m-" + m.id,
      icon: "image",
      title: m.name + " uploaded",
      meta: "Media Library - " + m.date,
      status: "published",
      when: parseLabel(m.date) ?? 0,
    }),
  );
  loadDownloads().slice(0, 2).forEach((d) =>
    activity.push({
      id: "d-" + d.id,
      icon: "download",
      title: d.title + " added",
      meta: "App Downloads - " + d.created,
      status: d.published === false ? "draft" : "published",
      when: parseLabel(d.created) ?? 0,
    }),
  );
  loadAds().slice(0, 2).forEach((a) =>
    activity.push({
      id: "a-" + a.id,
      icon: "trending",
      title: a.title + " ad",
      meta: "Ads Manager - " + a.created,
      status: adState(a) === "live" ? "published" : "draft",
      when: parseLabel(a.created) ?? 0,
    }),
  );
  activity.sort((a, b) => b.when - a.when);

  const shopTimes = shops.map((s) => parseLabel(s.created));
  const mediaTimes = media.map((m) => parseLabel(m.date));

  return {
    totalShops: shops.length,
    liveShops: shops.filter((s) => s.status === "live").length,
    newShopsThisMonth: shopTimes.filter((t) => t !== null && t >= monthStart).length,
    mediaCount: media.length,
    adsLive: loadAds().filter((a) => adState(a) === "live").length,
    adsTotal: loadAds().length,
    downloadsLive: loadDownloads().filter((d) => d.active && d.published !== false).length,
    downloadsTotal: loadDownloads().length,
    newMediaThisWeek: mediaTimes.filter((t) => t !== null && t >= weekAgo).length,
    pendingCount: pending.length,
    growth6: growth(shops, 6, now),
    growth12: growth(shops, 12, now),
    live6: liveCurve(shops, 6, now),
    live12: liveCurve(shops, 12, now),
    latestShops: [...shops].sort((a, b) => (parseLabel(b.created) ?? 0) - (parseLabel(a.created) ?? 0)).slice(0, 5),
    activity: activity.slice(0, 6),
    releases: store.list.slice(0, 5),
    liveVersion: store.live,
  };
}