// Backup and restore of everything the admin keeps in this browser.
// Not included on purpose: login session, login lock, sidebar state and Integrations (they hold credentials).

import { putFile } from "@/lib/downloads";
import { putMediaFile } from "@/lib/media";

export const BACKUP_PREFIX = "sp-admin-";
export const SKIP_KEYS = ["sp-admin-session", "sp-admin-login-lock", "sp-admin-nav-collapsed", "sp-admin-integrations"];
export const MAX_FILES_TOTAL = 60 * 1024 * 1024;

const DL_DB = "sp-admin-download-files";
const MEDIA_DB = "sp-admin-media-files";

export type FilePack = Record<string, { type: string; data: string }>;
export type BackupFile = {
  app: "saleproof-admin";
  version: 1;
  created: string;
  data: Record<string, string>;
  files?: { downloads: FilePack; media: FilePack };
};

function wanted(key: string): boolean {
  return key.startsWith(BACKUP_PREFIX) && !SKIP_KEYS.includes(key);
}

export function collectData(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !wanted(k)) continue;
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
  } catch {
    /* storage blocked */
  }
  return out;
}

export function storageInfo(): { keys: number; bytes: number } {
  const data = collectData();
  let bytes = 0;
  for (const [k, v] of Object.entries(data)) bytes += k.length + v.length;
  return { keys: Object.keys(data).length, bytes };
}

function allFrom(dbName: string): Promise<{ key: string; blob: Blob }[]> {
  return new Promise((resolve) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("files");
    };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction("files", "readonly");
        const store = tx.objectStore("files");
        const keys = store.getAllKeys();
        const vals = store.getAll();
        tx.oncomplete = () => {
          db.close();
          const out: { key: string; blob: Blob }[] = [];
          keys.result.forEach((k, i) => {
            const v: unknown = vals.result[i];
            if (v instanceof Blob) out.push({ key: String(k), blob: v });
          });
          resolve(out);
        };
        tx.onerror = () => {
          db.close();
          resolve([]);
        };
        tx.onabort = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    };
  });
}

function toDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

function toBlob(url: string): Blob | null {
  const i = url.indexOf(",");
  if (i < 0) return null;
  try {
    const bin = atob(url.slice(i + 1));
    const arr = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
    const m = /^data:([^;,]+)/.exec(url.slice(0, i));
    return new Blob([arr], { type: m ? m[1] : "application/octet-stream" });
  } catch {
    return null;
  }
}

async function pack(list: { key: string; blob: Blob }[]): Promise<FilePack> {
  const out: FilePack = {};
  for (const f of list) out[f.key] = { type: f.blob.type, data: await toDataUrl(f.blob) };
  return out;
}

export async function buildBackup(includeFiles: boolean): Promise<{ backup: BackupFile; fileCount: number; filesSkipped: boolean }> {
  const backup: BackupFile = { app: "saleproof-admin", version: 1, created: new Date().toISOString(), data: collectData() };
  let fileCount = 0;
  let filesSkipped = false;
  if (includeFiles) {
    const dl = await allFrom(DL_DB);
    const md = await allFrom(MEDIA_DB);
    const total = [...dl, ...md].reduce((sum, f) => sum + f.blob.size, 0);
    if (total > MAX_FILES_TOTAL) {
      filesSkipped = true;
    } else {
      backup.files = { downloads: await pack(dl), media: await pack(md) };
      fileCount = dl.length + md.length;
    }
  }
  return { backup, fileCount, filesSkipped };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseBackup(text: string): { ok: true; backup: BackupFile } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a valid JSON file." };
  }
  if (!isObj(raw) || raw.app !== "saleproof-admin" || raw.version !== 1 || !isObj(raw.data)) {
    return { ok: false, error: "This is not a SaleProof admin backup file." };
  }
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.data)) {
    if (wanted(k) && typeof v === "string") data[k] = v;
  }
  if (Object.keys(data).length === 0) return { ok: false, error: "The backup has no data to restore." };
  const backup: BackupFile = { app: "saleproof-admin", version: 1, created: String(raw.created ?? ""), data };
  const f = raw.files;
  if (isObj(f) && isObj(f.downloads) && isObj(f.media)) {
    backup.files = { downloads: f.downloads as FilePack, media: f.media as FilePack };
  }
  return { ok: true, backup };
}

const COUNTED: { key: string; label: string }[] = [
  { key: "sp-admin-shops", label: "Shops" },
  { key: "sp-admin-ads", label: "Ads" },
  { key: "sp-admin-downloads", label: "Downloads" },
  { key: "sp-admin-media", label: "Media files" },
  { key: "sp-admin-datasets", label: "Data sets" },

];

export function summarize(b: BackupFile): { label: string; count: number }[] {
  const out: { label: string; count: number }[] = [];
  for (const c of COUNTED) {
    const v = b.data[c.key];
    if (v === undefined) continue;
    try {
      const list: unknown = JSON.parse(v);
      if (Array.isArray(list)) out.push({ label: c.label, count: list.length });
    } catch {
      /* skip unreadable */
    }
  }
  return out;
}

// These two are never overwritten by a restore: a backup file could otherwise add Owner accounts
// or change who can open which page. Manage them in Admin Users.
const PROTECTED_ON_RESTORE = ["sp-admin-users", "sp-admin-permissions"];

// Writes every saved key from the backup (keys that are not in the backup stay as they are).
export function restoreData(b: BackupFile): number {
  let n = 0;
  for (const [k, v] of Object.entries(b.data)) {
    if (PROTECTED_ON_RESTORE.includes(k)) continue;
    try {
      localStorage.setItem(k, v);
      n += 1;
    } catch {
      /* storage full */
    }
  }
  return n;
}

export async function restoreFiles(b: BackupFile): Promise<number> {
  if (!b.files) return 0;
  let n = 0;
  for (const [id, f] of Object.entries(b.files.downloads)) {
    const blob = typeof f?.data === "string" ? toBlob(f.data) : null;
    if (blob && (await putFile(id, blob))) n += 1;
  }
  for (const [id, f] of Object.entries(b.files.media)) {
    const blob = typeof f?.data === "string" ? toBlob(f.data) : null;
    if (blob && (await putMediaFile(id, blob))) n += 1;
  }
  return n;
}