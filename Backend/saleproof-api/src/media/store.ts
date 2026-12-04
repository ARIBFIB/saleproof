export type MediaKind = "image" | "doc" | "other";

export type MediaRecord = {
  id: string;
  name: string;
  // What the browser said the file is (image/png ...). Used when the file is sent back.
  type: string;
  kind: MediaKind;
  size: number;
  createdAt: Date | null;
  createdBy: string | null;
};

export type MediaListQuery = { page: number; limit: number; sort: string; search?: string; kind?: MediaKind };
export type MediaStats = { total: number; images: number; docs: number; other: number; bytes: number };

export type MediaStore = {
  listMedia(q: MediaListQuery): Promise<{ items: MediaRecord[]; total: number }>;
  stats(): Promise<MediaStats>;
  findMedia(id: string): Promise<MediaRecord | null>;
  createMedia(input: { id: string; name: string; type: string; kind: MediaKind; size: number; by: string }): Promise<MediaRecord>;
  renameMedia(id: string, name: string): Promise<MediaRecord | null>;
  deleteMedia(id: string): Promise<boolean>;
};
