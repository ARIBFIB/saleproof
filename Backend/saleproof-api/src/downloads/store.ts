export const PLATFORMS = ["windows", "android", "ios", "mac", "linux", "archive", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type DownloadSource = "file" | "link";

export type DownloadRecord = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: Platform;
  source: DownloadSource;
  // File mode: the safe name the client site serves it under (public/downloads/<fileName>).
  fileName: string;
  originalName: string;
  type: string;
  size: number;
  // Link mode: the https address.
  url: string;
  // New items start as drafts and go live through Publish Center.
  published: boolean;
  active: boolean;
  createdAt: Date | null;
  publishedAt: Date | null;
};

export type DownloadListQuery = { page: number; limit: number; sort: string; search?: string; platform?: Platform; status?: "draft" | "published" };
export type DownloadStats = { total: number; published: number; drafts: number; active: number; bytes: number };

export class DuplicateFileNameError extends Error {
  constructor() {
    super("That file name is already used.");
  }
}

export type DownloadStore = {
  listDownloads(q: DownloadListQuery): Promise<{ items: DownloadRecord[]; total: number }>;
  stats(): Promise<DownloadStats>;
  findDownload(id: string): Promise<DownloadRecord | null>;
  createDownload(input: { id: string; title: string; desc: string; version: string; source: DownloadSource; platform: Platform; url: string; by: string }): Promise<DownloadRecord>;
  updateDownload(id: string, patch: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean }): Promise<DownloadRecord | null>;
  // Only a draft can get a (new) file. Throws DuplicateFileNameError when the name is taken.
  setFile(id: string, f: { fileName: string; originalName: string; type: string; size: number; platform: Platform }): Promise<DownloadRecord | null>;
  usedFileNames(): Promise<string[]>;
  deleteDownload(id: string): Promise<boolean>;
  // For Publish Center. Only drafts that are complete (a link, or a file that was uploaded).
  listDrafts(): Promise<{ id: string; title: string; hasFile: boolean }[]>;
  publishDrafts(ids: string[]): Promise<number>;
  deleteDrafts(ids: string[]): Promise<string[]>;
  // For the public read API (module 8): published and switched on.
  listLive(): Promise<DownloadRecord[]>;
};
