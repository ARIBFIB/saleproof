// The kinds of site settings that have a draft and a live copy. Later modules (features, components,
// downloads...) are added here, and Publish Center then publishes them together.
export type Pair = { en: string; ur: string };
export type ContentEntry = { key: string; en: string; ur: string };

export type DocKind = {
  id: string;
  // Stored value -> what the API returns.
  toApi(stored: unknown): unknown;
  // New live value from the current live value and the draft.
  promote(live: unknown, draft: unknown): unknown;
  // Text for the "waiting to publish" list, or null when the draft holds nothing.
  pending(draft: unknown): { title: string; meta: string } | null;
};

// MongoDB field names with dots are awkward, and content keys look like "nav.home",
// so content is stored as a list of { key, en, ur } and shown to the screen as a map.
const asList = (v: unknown): ContentEntry[] => (Array.isArray(v) ? (v as ContentEntry[]) : []);
export function contentToMap(v: unknown): Record<string, Pair> {
  const out: Record<string, Pair> = {};
  for (const e of asList(v)) out[e.key] = { en: e.en, ur: e.ur };
  return out;
}
export function mapToContent(m: Record<string, Pair>): ContentEntry[] {
  return Object.entries(m).map(([key, p]) => ({ key, en: p.en, ur: p.ur }));
}

export const contentKind: DocKind = {
  id: "content",
  toApi: contentToMap,
  // Saved text is added on top of what is already live (same as the admin screen did).
  promote: (live, draft) => mapToContent({ ...contentToMap(live), ...contentToMap(draft) }),
  pending(draft) {
    const n = asList(draft).length;
    if (n === 0) return null;
    return { title: n + (n === 1 ? " text change" : " text changes"), meta: "Content Manager - English / Urdu" };
  },
};

export const themeKind: DocKind = {
  id: "theme",
  toApi: (v) => v ?? null,
  promote: (_live, draft) => draft,
  pending: (draft) => (draft ? { title: "Theme settings updated", meta: "Theme Manager - colors, font, logo" } : null),
};

import { adsKind, featuresKind } from "./moreKinds.ts";

export const KINDS: Record<string, DocKind> = { content: contentKind, theme: themeKind, features: featuresKind, ads: adsKind };
export const KIND_IDS = Object.keys(KINDS);
