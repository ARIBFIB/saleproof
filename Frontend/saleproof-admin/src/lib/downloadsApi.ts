// Small pure helpers for Downloads Manager in api mode. No imports, so they can be unit tested with `node --test`.

export const DOWNLOADS_PAGE_SIZE = 20;
export type DownloadStatus = "" | "draft" | "published";
export type DlPlatform = "windows" | "android" | "ios" | "mac" | "linux" | "archive" | "other";

// One row of GET /downloads (the same shape the server's view() gives).
export type DownloadRow = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: DlPlatform;
  source: "file" | "link";
  fileName: string;
  originalName: string;
  size: number;
  url: string;
  hasFile: boolean;
  published: boolean;
  publishedAt: string | null;
  active: boolean;
  created: string;
  createdAt: string | null;
};

export const downloadsKeys = {
  all: ["downloads"] as const,
  list: (page: number, q = "", status: DownloadStatus = "") => ["downloads", "list", page, q, status] as const,
};

// GET /downloads?page=..&limit=..&sort=-createdAt[&search=..][&status=..]
export function downloadsPath(page: number, search: string, status: DownloadStatus, limit = DOWNLOADS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "-createdAt" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (status) p.set("status", status);
  return "/downloads?" + p.toString();
}

export const DOWNLOADS_PATH = "/downloads";
export const downloadPath = (id: string): string => "/downloads/" + encodeURIComponent(id);
export const downloadFilePath = (id: string): string => downloadPath(id) + "/file";

// The file is the request body. The name travels URL-encoded in a header, the browser's type in another.
export function downloadUploadHeaders(name: string, type: string): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/octet-stream", "x-file-name": encodeURIComponent(name) };
  if (type) h["x-file-type"] = type;
  return h;
}

const EXTS: Record<Exclude<DlPlatform, "other">, string[]> = {
  windows: ["exe", "msi", "msix", "appx", "bat"],
  android: ["apk", "aab", "xapk"],
  ios: ["ipa"],
  mac: ["dmg", "pkg", "app"],
  linux: ["deb", "rpm", "appimage", "run", "sh", "snap"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz"],
};

// Guess the platform of a link from its file name (the part before any ?query).
export function platformFromLink(link: string): DlPlatform {
  const clean = link.trim().split("?")[0].split("#")[0];
  const i = clean.lastIndexOf(".");
  const ext = i >= 0 ? clean.slice(i + 1).toLowerCase() : "";
  for (const p of Object.keys(EXTS) as Exclude<DlPlatform, "other">[]) if (EXTS[p].includes(ext)) return p;
  return "other";
}

export type DownloadForm = { title: string; desc: string; version: string; source: "file" | "link"; link: string; platform: DlPlatform | "auto" };

// POST /downloads. A file has no link and no platform (the server reads it from the file name).
export function createBody(f: DownloadForm): { title: string; desc: string; version: string; source: "file" | "link"; url?: string; platform?: DlPlatform } {
  const body: { title: string; desc: string; version: string; source: "file" | "link"; url?: string; platform?: DlPlatform } = {
    title: f.title.trim(),
    desc: f.desc.trim(),
    version: f.version.trim(),
    source: f.source,
  };
  if (f.source === "link") {
    body.url = f.link.trim();
    body.platform = f.platform === "auto" ? platformFromLink(f.link) : f.platform;
  }
  return body;
}

// PATCH /downloads/:id. Only what really changed. An empty object means there is nothing to save.
export function editBody(row: DownloadRow, f: DownloadForm): { title?: string; desc?: string; version?: string; url?: string; platform?: DlPlatform } {
  const out: { title?: string; desc?: string; version?: string; url?: string; platform?: DlPlatform } = {};
  if (f.title.trim() !== row.title) out.title = f.title.trim();
  if (f.desc.trim() !== row.desc) out.desc = f.desc.trim();
  if (f.version.trim() !== row.version) out.version = f.version.trim();
  if (row.source === "link") {
    if (f.link.trim() !== row.url) out.url = f.link.trim();
    const platform = f.platform === "auto" ? platformFromLink(f.link) : f.platform;
    if (platform !== row.platform) out.platform = platform;
  }
  return out;
}

export function statusLabel(row: { published: boolean; active: boolean }): "Draft" | "Visible" | "Hidden" {
  if (!row.published) return "Draft";
  return row.active ? "Visible" : "Hidden";
}

// Name for the file the admin saves from the server.
export function savedName(row: { originalName: string; fileName: string }): string {
  return row.originalName || row.fileName || "download";
}
