// Storage layer for custom components.
// For now: browser IndexedDB. Later: replace only the functions in this file with API/database calls.

export type ComponentStatus = "draft" | "published";
export type ComponentCategory = "Background" | "Border" | "Button" | "Other";

export interface ExtraFile {
  name: string;
  code: string;
}

export interface ComponentRecord {
  id: string;
  name: string;
  category: ComponentCategory;
  description: string;
  fileName: string;
  source: string;
  demo: string;
  packages: string[];
  files?: ExtraFile[];
  status: ComponentStatus;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = "saleproof-components";
const STORE = "components";

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "c-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const rq = fn(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(rq.result as T);
        };
        t.onerror = () => {
          db.close();
          reject(t.error ?? new Error("IndexedDB error"));
        };
        t.onabort = () => {
          db.close();
          reject(t.error ?? new Error("IndexedDB aborted"));
        };
      })
  );
}

export async function listComponents(): Promise<ComponentRecord[]> {
  const all = await run<ComponentRecord[]>("readonly", (s) => s.getAll());
  return all.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

export function getComponent(id: string): Promise<ComponentRecord | undefined> {
  return run<ComponentRecord | undefined>("readonly", (s) => s.get(id));
}

export async function saveComponent(rec: ComponentRecord): Promise<void> {
  await run("readwrite", (s) => s.put(rec));
}

export async function deleteComponent(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
}

// ---- Backup export / import ----

export async function exportAll(): Promise<string> {
  const items = await listComponents();
  return JSON.stringify({ app: "saleproof-components", version: 1, exportedAt: new Date().toISOString(), components: items }, null, 2);
}

function isRecord(x: unknown): x is ComponentRecord {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return typeof r.id === "string" && typeof r.name === "string" && typeof r.source === "string" && typeof r.demo === "string";
}

export async function importAll(json: string): Promise<number> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("The import file is not valid JSON.");
  }
  const list = (data as { components?: unknown })?.components;
  if (!Array.isArray(list)) throw new Error("The import file has no 'components' list.");
  const good = list.filter(isRecord);
  if (good.length === 0) throw new Error("The import file has no valid components.");
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    const s = t.objectStore(STORE);
    good.forEach((r) =>
      s.put({
        ...r,
        category: r.category || "Other",
        description: r.description || "",
        fileName: r.fileName || "component.tsx",
        packages: Array.isArray(r.packages) ? r.packages : [],
        status: r.status === "published" ? "published" : "draft",
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString(),
      })
    );
    t.oncomplete = () => {
      db.close();
      resolve();
    };
    t.onerror = () => {
      db.close();
      reject(t.error ?? new Error("Import failed"));
    };
  });
  return good.length;
}