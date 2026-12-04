// Placeholder logic (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type AdSlot = "top" | "inline" | "detail";
export type Ad = {
  id: string;
  title: string;
  text: string;
  image: string;
  link: string;
  slot: AdSlot;
  target: string[]; // shop ids. Empty list = every shop.
  start: string; // yyyy-mm-dd or ""
  end: string; // yyyy-mm-dd or ""
  active: boolean;
  created: string;
};
export type AdState = "live" | "paused" | "scheduled" | "expired";

export const ADS_KEY = "sp-admin-ads";

export const SLOT_ORDER: AdSlot[] = ["top", "inline", "detail"];
export const SLOTS: Record<AdSlot, { label: string; desc: string }> = {
  top: { label: "Top banner", desc: "Wide banner under the shop header, on every page." },
  inline: { label: "Inside the list", desc: "Shown between items on the main list or grid." },
  detail: { label: "Item page", desc: "Shown at the bottom of every item page." },
};

export const AD_STATE_LABEL: Record<AdState, string> = { live: "Running", paused: "Paused", scheduled: "Scheduled", expired: "Ended" };
export const AD_STATE_BADGE: Record<AdState, string> = {
  live: "badge-published",
  paused: "badge-draft",
  scheduled: "badge-review",
  expired: "badge-muted",
};

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function adState(a: Ad): AdState {
  if (!a.active) return "paused";
  const t = todayIso();
  if (a.start && a.start > t) return "scheduled";
  if (a.end && a.end < t) return "expired";
  return "live";
}

const URL_RE = /^https?:\/\/\S+$/i;

// Returns an error message, or "" when the ad can be saved.
export function checkAd(f: { title: string; link: string; image: string; start: string; end: string }): string {
  if (f.title.trim().length < 3) return "Enter an ad title (at least 3 characters).";
  if (!URL_RE.test(f.link.trim())) return "The link must start with http:// or https://";
  if (f.image.trim() !== "" && !URL_RE.test(f.image.trim()) && !f.image.startsWith("data:image/")) return "The image link must start with http:// or https://, or upload a picture.";
  if (f.start && f.end && f.end < f.start) return "The end date must be on or after the start date.";
  return "";
}

export function loadAds(): Ad[] {
  try {
    const raw = localStorage.getItem(ADS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Ad[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved ads */
  }
  return [];
}

export function saveAds(list: Ad[]): boolean {
  try {
    localStorage.setItem(ADS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function dateLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}