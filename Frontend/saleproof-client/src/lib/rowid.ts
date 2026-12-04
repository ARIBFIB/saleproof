import type { Row } from "@/lib/types";

// A short address for every record, made from the record's own content (not from its place in the list).
// It stays the same when other records are added, removed or moved. Two identical records get -2, -3 ...
// Looks like: r1k3x9a2b   (always starts with "r", so it can never be mistaken for an old record number).

// 53-bit string hash (cyrb53).
function hash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

type Index = { ids: string[]; byId: Map<string, number> };

// The rows array of a loaded data file never changes, so the ids are computed once and kept with it.
const cache = new WeakMap<Row[], Index>();

function indexOf(rows: Row[]): Index {
  const hit = cache.get(rows);
  if (hit) return hit;
  const seen = new Map<string, number>();
  const ids: string[] = [];
  const byId = new Map<string, number>();
  rows.forEach((row, i) => {
    const base = "r" + hash(JSON.stringify(row));
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : base + "-" + n;
    ids.push(id);
    byId.set(id, i);
  });
  const made = { ids, byId };
  cache.set(rows, made);
  return made;
}

// The id of every record, in list order.
export function rowIds(rows: Row[]): string[] {
  return indexOf(rows).ids;
}

// The place of a record in the list, or -1 when there is no record with this id.
export function indexOfRow(rows: Row[], id: string): number {
  return indexOf(rows).byId.get(id) ?? -1;
}