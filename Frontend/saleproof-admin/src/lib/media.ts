// Placeholder data. Replace with api() calls (src/lib/api.ts) and real uploads when the backend is ready.

export type MediaKind = "image" | "doc" | "other";
export type Media = { id: string; name: string; size: number; kind: MediaKind; date: string; url?: string };

export const MEDIA_KEY = "sp-admin-media";
export const MAX_BYTES = 25 * 1024 * 1024;

export const SEED: Media[] = [
  { id: "m1", name: "hero-banner.jpg", size: 412000, kind: "image", date: "27 Nov 2026" },
  { id: "m2", name: "logo-ali-traders.png", size: 38500, kind: "image", date: "27 Nov 2026" },
  { id: "m3", name: "product-rice-5kg.jpg", size: 186000, kind: "image", date: "26 Nov 2026" },
  { id: "m4", name: "product-oil-1l.jpg", size: 152000, kind: "image", date: "26 Nov 2026" },
  { id: "m5", name: "price-list.pdf", size: 904000, kind: "doc", date: "24 Nov 2026" },
  { id: "m6", name: "shop-front.png", size: 622000, kind: "image", date: "20 Nov 2026" },
  { id: "m7", name: "terms-and-conditions.pdf", size: 218000, kind: "doc", date: "15 Nov 2026" },
  { id: "m8", name: "favicon.svg", size: 2100, kind: "image", date: "12 Nov 2026" },
];

const TONES = [
  "linear-gradient(135deg, #5e35b1, #9575cd)",
  "linear-gradient(135deg, #1e88e5, #64b5f6)",
  "linear-gradient(135deg, #00897b, #4db6ac)",
  "linear-gradient(135deg, #fb8c00, #ffb74d)",
  "linear-gradient(135deg, #d81b60, #f06292)",
  "linear-gradient(135deg, #3949ab, #7986cb)",
];

export function tone(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return TONES[sum % TONES.length];
}

export function kindOf(name: string, type: string): MediaKind {
  if (type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) return "image";
  if (type === "application/pdf" || /\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(name)) return "doc";
  return "other";
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toUpperCase() : "FILE";
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function dateLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function loadMedia(): Media[] {
  try {
    const raw = localStorage.getItem(MEDIA_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Media[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved list: use the seed */
  }
  return SEED;
}

// Only the file info is saved. Browser preview links are not kept.
export function saveMedia(list: Media[]): boolean {
  try {
    const plain = list.map((m) => ({ id: m.id, name: m.name, size: m.size, kind: m.kind, date: m.date }));
    localStorage.setItem(MEDIA_KEY, JSON.stringify(plain));
    return true;
  } catch {
    return false;
  }
}

// ---- file storage (IndexedDB): keeps the real files so previews and downloads survive a refresh ----
const FILES_DB = "sp-admin-media-files";

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FILES_DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("files");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runFiles<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openFilesDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("files", mode);
    const rq = fn(tx.objectStore("files"));
    tx.oncomplete = () => {
      db.close();
      resolve(rq.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function putMediaFile(id: string, file: Blob): Promise<boolean> {
  try {
    await runFiles("readwrite", (s) => s.put(file, id));
    return true;
  } catch {
    return false;
  }
}

export async function getMediaFile(id: string): Promise<Blob | null> {
  try {
    const b = await runFiles<unknown>("readonly", (s) => s.get(id));
    return b instanceof Blob ? b : null;
  } catch {
    return null;
  }
}

export async function deleteMediaFile(id: string): Promise<void> {
  try {
    await runFiles("readwrite", (s) => s.delete(id));
  } catch {
    /* nothing to delete */
  }
}