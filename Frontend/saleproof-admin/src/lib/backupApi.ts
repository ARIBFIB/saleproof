// Small pure helpers for Backup / Restore in api mode. No imports, so they can be unit tested with `node --test`.

export const BACKUP_PATH = "/backup";
export const RESTORE_PATH = "/backup/restore";
export const BACKUP_FORMAT = "saleproof-backup";
export const MAX_BACKUP_DOCS = 20; // the server accepts at most 20 documents

export type BackupDoc = { key: string; live?: unknown; draft?: unknown };
export type ApiBackup = { format: string; version: 1; createdAt: string; docs: BackupDoc[] };

const LABELS: Record<string, string> = {
  content: "Website content",
  theme: "Theme",
  features: "Feature toggles",
  ads: "Ads",
};

export function docLabel(key: string): string {
  return LABELS[key] ?? key;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// Reads the chosen file. Only the fields the server accepts are kept, so nothing else is sent.
export function parseApiBackup(text: string): { ok: true; backup: ApiBackup } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a valid JSON file." };
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT || raw.version !== 1 || !Array.isArray(raw.docs)) {
    return { ok: false, error: "This is not a SaleProof server backup. A backup made in demo mode cannot be used here." };
  }
  if (raw.docs.length > MAX_BACKUP_DOCS) return { ok: false, error: "The backup has too many items." };
  const docs: BackupDoc[] = [];
  for (const d of raw.docs) {
    if (!isObj(d) || typeof d.key !== "string" || !d.key) return { ok: false, error: "The backup file is damaged." };
    const doc: BackupDoc = { key: d.key };
    if (d.live !== undefined && d.live !== null) doc.live = d.live;
    if (d.draft !== undefined && d.draft !== null) doc.draft = d.draft;
    docs.push(doc);
  }
  if (docs.length === 0) return { ok: false, error: "The backup has no data to restore." };
  return { ok: true, backup: { format: BACKUP_FORMAT, version: 1, createdAt: typeof raw.createdAt === "string" ? raw.createdAt : "", docs } };
}

// One row per item: the server restores the live copy (else the draft) as a draft.
export function summarizeApi(b: ApiBackup): { label: string; usable: boolean }[] {
  return b.docs.map((d) => ({ label: docLabel(d.key), usable: d.live !== undefined || d.draft !== undefined }));
}

export function backupFileName(now: Date = new Date()): string {
  return "saleproof-backup-" + now.toISOString().slice(0, 10) + ".json";
}
