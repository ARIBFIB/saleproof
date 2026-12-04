// Placeholder storage. Details are saved in localStorage, the files themselves in IndexedDB (no 5 MB limit).
// Replace with api() calls (src/lib/api.ts) and real file storage when the backend is ready.

export type Platform = "windows" | "android" | "ios" | "mac" | "linux" | "archive" | "other";
export type DownloadSource = "file" | "link";
export type DownloadItem = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: Platform;
  source: DownloadSource;
  fileName: string; // file mode: name inside saleproof-client\public\downloads
  originalName: string;
  size: number;
  url: string; // link mode: external https link
  published?: boolean; // false = waiting in Publish Center (missing = published)
  active: boolean;
  created: string;
};

export const DOWNLOADS_KEY = "sp-admin-downloads";
export const FILES_DB = "sp-admin-download-files";
export const MAX_FILE_BYTES = 500 * 1024 * 1024;

export const PLATFORM_LABEL: Record<Platform, string> = {
  windows: "Windows",
  android: "Android",
  ios: "iPhone / iPad",
  mac: "macOS",
  linux: "Linux",
  archive: "Archive",
  other: "Other file",
};

const EXTS: Record<Platform, string[]> = {
  windows: ["exe", "msi", "msix", "appx", "bat"],
  android: ["apk", "aab", "xapk"],
  ios: ["ipa"],
  mac: ["dmg", "pkg", "app"],
  linux: ["deb", "rpm", "appimage", "run", "sh", "snap"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz"],
  other: [],
};

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function platformOf(name: string): Platform {
  const ext = extOf(name);
  for (const p of Object.keys(EXTS) as Platform[]) {
    if (EXTS[p].includes(ext)) return p;
  }
  return "other";
}

// Safe name for public\downloads: letters, numbers, dot, dash, underscore. Never repeats a name already used.
export function safeFileName(name: string, used: string[]): string {
  let base = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "");
  if (!base) base = "file";
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  let out = base;
  let n = 2;
  while (used.includes(out)) {
    out = stem + "-" + n + ext;
    n += 1;
  }
  return out;
}

export function formatSize(bytes: number): string {
  if (bytes <= 0) return "-";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
}

export function dateLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const URL_RE = /^https?:\/\/\S+$/i;

// Returns an error message, or "" when the item can be saved.
export function checkDownload(f: { title: string; source: DownloadSource; link: string; hasFile: boolean }): string {
  if (f.title.trim().length < 2) return "Enter a title (at least 2 characters).";
  if (f.source === "file" && !f.hasFile) return "Choose a file to upload.";
  if (f.source === "link" && !URL_RE.test(f.link.trim())) return "The link must start with http:// or https://";
  return "";
}

export function loadDownloads(): DownloadItem[] {
  try {
    const raw = localStorage.getItem(DOWNLOADS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as DownloadItem[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved list */
  }
  return [];
}

export function saveDownloads(list: DownloadItem[]): boolean {
  try {
    localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// ---- file storage (IndexedDB) ----

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FILES_DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("files");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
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

export async function putFile(id: string, file: Blob): Promise<boolean> {
  try {
    await run("readwrite", (s) => s.put(file, id));
    return true;
  } catch {
    return false;
  }
}

export async function getFile(id: string): Promise<Blob | null> {
  try {
    const b = await run<unknown>("readonly", (s) => s.get(id));
    return b instanceof Blob ? b : null;
  } catch {
    return null;
  }
}

export async function deleteFile(id: string): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(id));
  } catch {
    /* nothing to delete */
  }
}

// What the client site receives in site-data.json. Only active items.
export function exportDownloads() {
  return loadDownloads()
    .filter((d) => d.active && d.published !== false)
    .map((d) => ({
      id: d.id,
      title: d.title,
      desc: d.desc,
      version: d.version,
      platform: d.platform,
      size: d.source === "file" ? d.size : 0,
      fileName: d.source === "file" ? d.fileName : "",
      href: d.source === "file" ? "/downloads/" + encodeURIComponent(d.fileName) : d.url.trim(),
      external: d.source === "link",
    }));
}

// ---- Publish Center: new downloads wait as drafts (published === false) until published ----
export function pendingDownloads(): DownloadItem[] {
  return loadDownloads().filter((d) => d.published === false);
}

export function publishDownloads(): void {
  const list = loadDownloads();
  if (!list.some((d) => d.published === false)) return;
  saveDownloads(list.map((d) => (d.published === false ? { ...d, published: true } : d)));
}

export function discardDownloadDrafts(): void {
  const list = loadDownloads();
  const gone = list.filter((d) => d.published === false);
  if (gone.length === 0) return;
  saveDownloads(list.filter((d) => d.published !== false));
  gone.forEach((d) => {
    if (d.source === "file") void deleteFile(d.id);
  });
}