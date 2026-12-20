// Small pure helpers for Content Manager and Publish Center in api mode. No imports, so they can be unit tested with `node --test`.

export type Pair = { en: string; ur: string };

export const samePair = (a: Pair, b: Pair): boolean => a.en === b.en && a.ur === b.ur;

// Only the texts that differ from what is live (or from the built-in text). This is what PUT /content/draft receives.
export function changedEntries(keys: string[], edits: Record<string, Pair>, base: (key: string) => Pair): Record<string, Pair> {
  const out: Record<string, Pair> = {};
  for (const k of keys) {
    const e = edits[k];
    if (e && !samePair(e, base(k))) out[k] = e;
  }
  return out;
}

const SCOPE_LABEL: Record<string, string> = {
  content: "Content Manager (texts)",
  theme: "Theme Manager",
  features: "Feature Toggles",
  ads: "Ads Manager",
  datasets: "Data Manager",
  downloads: "Downloads Manager",
};

export const scopeLabel = (id: string): string => SCOPE_LABEL[id] ?? id;

// Which icon a waiting item uses in the list.
const SCOPE_ICON: Record<string, "type" | "palette" | "toggle" | "layout" | "database" | "download" | "upload"> = {
  content: "type",
  theme: "palette",
  features: "toggle",
  ads: "layout",
  datasets: "database",
  downloads: "download",
};

export const scopeIcon = (id: string) => SCOPE_ICON[id] ?? "upload";

export type HistoryItem = { id: string; key: string; by: string; at: string };

export const HISTORY_LIMIT = 50;
export const historyPath = (limit = HISTORY_LIMIT): string => "/publish/history?limit=" + Math.min(100, Math.max(1, Math.floor(limit)));

// The list is newest first, so the first entry of each kind is the one that is live now.
export function liveIds(items: HistoryItem[]): Set<string> {
  const seen = new Set<string>();
  const live = new Set<string>();
  for (const it of items) {
    if (seen.has(it.key)) continue;
    seen.add(it.key);
    live.add(it.id);
  }
  return live;
}