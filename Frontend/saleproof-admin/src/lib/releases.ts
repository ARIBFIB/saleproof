import type { IconName } from "@/components/Icon";
import { RELEASES } from "@/lib/mock";
import { loadDatasets, saveDatasets } from "@/lib/datasets";
import { discardDownloadDrafts, pendingDownloads, publishDownloads } from "@/lib/downloads";
import { commitDraft, pendingChanges, removeDraft } from "@/lib/features";
import { keepAsLive } from "@/lib/live";
import { COMPONENTS_DRAFT_KEY, hasComponentDraft, publishComponents } from "@/lib/buttons";
import { BACKGROUND_DRAFT_KEY, hasBackgroundDraft, publishBackground } from "@/lib/backgrounds";
import { BORDER_DRAFT_KEY, hasBorderDraft, publishBorder } from "@/lib/borders";

// Simulated publishing (localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Release = { version: string; scope: string; items: number; date: string };
export type Store = { list: Release[]; live: string };
export type Pending = { id: string; icon: IconName; title: string; meta: string };

export const CONTENT_KEY = "sp-admin-content-draft";
export const THEME_DRAFT_KEY = "sp-admin-theme-draft";
export const RELEASE_KEY = "sp-admin-releases";

function patchOf(version: string): number {
  const n = parseInt(version.split(".").pop() ?? "0", 10);
  return Number.isNaN(n) ? 0 : n;
}

export function seed(): Store {
  const list: Release[] = RELEASES.filter((r) => r.status === "published").map((r) => ({
    version: r.version,
    scope: r.scope,
    items: 1,
    date: r.date,
  }));
  return { list, live: list[0]?.version ?? "" };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(RELEASE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Store;
      if (Array.isArray(s.list) && typeof s.live === "string") return s;
    }
  } catch {
    /* no saved history: use the seed */
  }
  return seed();
}

export function saveStore(s: Store): boolean {
  try {
    localStorage.setItem(RELEASE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function nextVersion(list: Release[]): string {
  const max = Math.max(...RELEASES.map((r) => patchOf(r.version)), ...list.map((r) => patchOf(r.version)));
  return "v1.0." + (max + 1);
}

export function todayLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function loadPending(): Pending[] {
  const out: Pending[] = [];
  try {
    const raw = localStorage.getItem(CONTENT_KEY);
    if (raw) {
      const n = Object.keys(JSON.parse(raw) as Record<string, unknown>).length;
      if (n > 0) {
        out.push({
          id: "content",
          icon: "type",
          title: n + (n === 1 ? " text change" : " text changes"),
          meta: "Content Manager - English / Urdu",
        });
      }
    }
  } catch {
    /* ignore a broken draft */
  }
  try {
    if (localStorage.getItem(THEME_DRAFT_KEY)) {
      out.push({ id: "theme", icon: "palette", title: "Theme settings updated", meta: "Theme Manager - colors, font, logo" });
    }
  } catch {
    /* ignore */
  }
  try {
    const drafts = loadDatasets().filter((d) => !d.published);
    if (drafts.length > 0) {
      out.push({
        id: "data",
        icon: "database",
        title: drafts.length + (drafts.length === 1 ? " data set" : " data sets"),
        meta: "Data Manager - " + drafts.map((d) => d.name).join(", "),
      });
    }
  } catch {
    /* ignore */
  }
  try {
    const changed = pendingChanges();
    if (changed.length > 0) {
      out.push({
        id: "features",
        icon: "toggle",
        title: changed.length + (changed.length === 1 ? " feature change" : " feature changes"),
        meta: "Feature Toggles - " + changed.map((f) => f.label).slice(0, 3).join(", ") + (changed.length > 3 ? "..." : ""),
      });
    }
  } catch {
    /* ignore */
  }
  try {
    if (hasComponentDraft()) {
      out.push({ id: "components", icon: "layout", title: "Component design updated", meta: "Component Designer - buttons" });
    }
  } catch {
    /* ignore */
  }
  try {
    if (hasBorderDraft()) {
      out.push({ id: "border", icon: "layout", title: "Border updated", meta: "Component Designer - borders" });
    }
    if (hasBackgroundDraft()) {
      out.push({ id: "background", icon: "layout", title: "Background updated", meta: "Component Designer - backgrounds" });
    }
  } catch {
    /* ignore */
  }
  try {
    const waiting = pendingDownloads();
    if (waiting.length > 0) {
      out.push({
        id: "downloads",
        icon: "download",
        title: waiting.length + (waiting.length === 1 ? " new download" : " new downloads"),
        meta: "App Downloads - " + waiting.map((d) => d.title).slice(0, 3).join(", ") + (waiting.length > 3 ? "..." : ""),
      });
    }
  } catch {
    /* ignore */
  }
  return out;
}

// Removes the content and theme drafts only.
export function clearDrafts(): void {
  try {
    localStorage.removeItem(CONTENT_KEY);
    localStorage.removeItem(THEME_DRAFT_KEY);
    localStorage.removeItem(COMPONENTS_DRAFT_KEY);
    localStorage.removeItem(BACKGROUND_DRAFT_KEY);
    localStorage.removeItem(BORDER_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

// Publish: clear drafts, mark every saved data set as Published, make feature changes live.
export function publishDrafts(): void {
  publishComponents();
  publishBackground();
  publishBorder();
  keepAsLive();
  clearDrafts();
  saveDatasets(loadDatasets().map((d) => ({ ...d, published: true })));
  commitDraft();
  publishDownloads();
}

// Discard all: clear drafts, remove data sets that were never published, drop feature drafts.
export function discardDrafts(): void {
  clearDrafts();
  saveDatasets(loadDatasets().filter((d) => d.published));
  removeDraft();
  discardDownloadDrafts();
}
