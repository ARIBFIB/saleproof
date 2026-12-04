import { BACKGROUND_LIVE_KEY } from "@/lib/backgrounds";
import { BORDER_LIVE_KEY } from "@/lib/borders";
import { COMPONENTS_LIVE_KEY } from "@/lib/buttons";
import { loadDatasets, saveDatasets, type Dataset } from "@/lib/datasets";
import { LIVE_KEY as FEATURES_LIVE_KEY } from "@/lib/features";
import { CONTENT_LIVE_KEY, THEME_LIVE_KEY } from "@/lib/live";

// A snapshot is a copy of everything that is LIVE at the moment a version is published.
// Rolling back to a version puts that copy back. Saved in localStorage for now;
// replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Snapshot = {
  version: string;
  taken: string;
  live: Record<string, string>; // raw saved values of the live keys
  datasets: Dataset[]; // published data sets at that time
};

export const SNAPSHOT_KEY = "sp-admin-snapshots";
export const MAX_SNAPSHOTS = 5;

const LIVE_KEYS: string[] = [
  CONTENT_LIVE_KEY,
  THEME_LIVE_KEY,
  FEATURES_LIVE_KEY,
  COMPONENTS_LIVE_KEY,
  BACKGROUND_LIVE_KEY,
  BORDER_LIVE_KEY,
];

function isSnapshot(v: unknown): v is Snapshot {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Snapshot;
  return typeof s.version === "string" && typeof s.live === "object" && s.live !== null && Array.isArray(s.datasets);
}

export function loadSnapshots(): Snapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (raw) {
      const list = JSON.parse(raw) as unknown;
      if (Array.isArray(list)) return list.filter(isSnapshot);
    }
  } catch {
    /* no saved snapshots */
  }
  return [];
}

export function snapshotVersions(): string[] {
  return loadSnapshots().map((s) => s.version);
}

export function hasSnapshot(version: string): boolean {
  return loadSnapshots().some((s) => s.version === version);
}

// Copies what is live right now.
export function captureLive(version: string): Snapshot {
  const live: Record<string, string> = {};
  for (const k of LIVE_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) live[k] = v;
    } catch {
      /* ignore */
    }
  }
  let datasets: Dataset[] = [];
  try {
    datasets = loadDatasets().filter((d) => d.published);
  } catch {
    /* ignore */
  }
  return { version, taken: new Date().toISOString(), live, datasets };
}

// Keeps the newest MAX_SNAPSHOTS. If storage is full, older snapshots are dropped until it fits.
export function saveSnapshot(s: Snapshot): boolean {
  let list = [s, ...loadSnapshots().filter((x) => x.version !== s.version)].slice(0, MAX_SNAPSHOTS);
  while (list.length > 0) {
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(list));
      return true;
    } catch {
      if (list.length === 1) return false;
      list = list.slice(0, -1);
    }
  }
  return false;
}

// Data sets in the snapshot come back as they were. Data sets that were published later become drafts
// (nothing is deleted). Data sets that were never published are left alone.
function mergeDatasets(snap: Dataset[]): Dataset[] {
  const current = loadDatasets();
  const byId = new Map<string, Dataset>(snap.map((d) => [d.id, d]));
  const out: Dataset[] = current.map((d) => {
    const s = byId.get(d.id);
    if (s) return { ...s, published: true };
    return d.published ? { ...d, published: false } : d;
  });
  const have = new Set(current.map((d) => d.id));
  for (const s of snap) {
    if (!have.has(s.id)) out.push({ ...s, published: true });
  }
  return out;
}

// Puts a version's live data back. Saved drafts are not touched.
export function applySnapshot(version: string): boolean {
  const s = loadSnapshots().find((x) => x.version === version);
  if (!s) return false;
  try {
    for (const k of LIVE_KEYS) {
      if (k in s.live) localStorage.setItem(k, s.live[k]);
      else localStorage.removeItem(k);
    }
    return saveDatasets(mergeDatasets(s.datasets));
  } catch {
    return false;
  }
}