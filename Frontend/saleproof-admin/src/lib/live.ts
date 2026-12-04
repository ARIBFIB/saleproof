// What is published (live) for texts and theme. Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Pair = { en: string; ur: string };

export const CONTENT_DRAFT_KEY = "sp-admin-content-draft";
export const CONTENT_LIVE_KEY = "sp-admin-content-live";
export const THEME_DRAFT = "sp-admin-theme-draft";
export const THEME_LIVE_KEY = "sp-admin-theme-live";

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pairs(v: unknown): Record<string, Pair> {
  const out: Record<string, Pair> = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v)) {
    if (isObj(val) && typeof val.en === "string" && typeof val.ur === "string") out[k] = { en: val.en, ur: val.ur };
  }
  return out;
}

export function loadLiveContent(): Record<string, Pair> {
  return pairs(readJson(CONTENT_LIVE_KEY));
}

export function loadDraftContent(): Record<string, Pair> {
  return pairs(readJson(CONTENT_DRAFT_KEY));
}

export function loadLiveTheme(): Record<string, unknown> | null {
  const v = readJson(THEME_LIVE_KEY);
  return isObj(v) ? v : null;
}

export function loadDraftTheme(): Record<string, unknown> | null {
  const v = readJson(THEME_DRAFT);
  return isObj(v) ? v : null;
}

// Called when you publish: the saved text and theme drafts become the live ones.
export function keepAsLive(): void {
  const content = { ...loadLiveContent(), ...loadDraftContent() };
  try {
    if (Object.keys(content).length > 0) localStorage.setItem(CONTENT_LIVE_KEY, JSON.stringify(content));
  } catch {
    /* ignore */
  }
  const theme = loadDraftTheme();
  try {
    if (theme) localStorage.setItem(THEME_LIVE_KEY, JSON.stringify(theme));
  } catch {
    /* ignore */
  }
}