// Small pure helpers for Data Manager in api mode. No imports, so they can be unit tested with `node --test`.

export const DATASETS_PAGE_SIZE = 20;
export const DATASETS_PATH = "/datasets";
// The server refuses a request body over 2 MB. A little less is allowed here so the screen says it first.
export const BODY_LIMIT_BYTES = 2 * 1024 * 1024 - 8 * 1024;

export type DatasetStatus = "" | "draft" | "published";
export type DatasetMap = Record<string, string>;

// One row of GET /datasets (no records inside).
export type DatasetRow = {
  id: string;
  name: string;
  layout: string;
  map: DatasetMap;
  fields: number;
  records: number;
  created: string;
  createdAt: string | null;
  published: boolean;
  publishedAt: string | null;
  shops: number;
};

export const dataKeys = {
  all: ["datasets"] as const,
  list: (page: number, q = "", status: DatasetStatus = "") => ["datasets", "list", page, q, status] as const,
};

// GET /datasets?page=..&limit=..&sort=-createdAt[&search=..][&status=..]
export function datasetsPath(page: number, search: string, status: DatasetStatus, limit = DATASETS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (status) p.set("status", status);
  return "/datasets?" + p.toString();
}

export const datasetPath = (id: string): string => "/datasets/" + encodeURIComponent(id);

// A field match without the "- none -" entries.
export function cleanMap(map: DatasetMap): DatasetMap {
  const out: DatasetMap = {};
  for (const k of Object.keys(map).sort()) if ((map[k] ?? "") !== "") out[k] = map[k];
  return out;
}

export function sameMap(a: DatasetMap, b: DatasetMap): boolean {
  return JSON.stringify(cleanMap(a)) === JSON.stringify(cleanMap(b));
}

// POST /datasets
export function createBody<R>(f: { name: string; layout: string; map: DatasetMap; rows: R[] }): { name: string; layout: string; map: DatasetMap; rows: R[] } {
  return { name: f.name.trim(), layout: f.layout, map: cleanMap(f.map), rows: f.rows };
}

// PATCH /datasets/:id. Only what changed. A new format always travels with its field match (the server needs both).
export function patchBody(
  base: { name: string; layout: string; map: DatasetMap },
  next: { name: string; layout: string; map: DatasetMap },
): { name?: string; layout?: string; map?: DatasetMap } {
  const out: { name?: string; layout?: string; map?: DatasetMap } = {};
  if (next.name.trim() !== base.name) out.name = next.name.trim();
  if (next.layout !== base.layout) {
    out.layout = next.layout;
    out.map = cleanMap(next.map);
  } else if (!sameMap(next.map, base.map)) {
    out.map = cleanMap(next.map);
  }
  return out;
}

// True when the request would be over the server limit.
export function tooBig(body: unknown): boolean {
  return new TextEncoder().encode(JSON.stringify(body)).length > BODY_LIMIT_BYTES;
}

export function statusLabel(d: { published: boolean }): "Published" | "Draft" {
  return d.published ? "Published" : "Draft";
}
