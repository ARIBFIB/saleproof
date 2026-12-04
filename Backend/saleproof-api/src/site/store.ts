// One "document" per kind of site setting (content, theme, later features, components...).
// Each has a draft (what the admin is editing) and a live copy (what visitors see).
export type SiteDoc = {
  key: string;
  draft: unknown | null;
  live: unknown | null;
  rev: number;
  draftUpdatedAt: Date | null;
  liveUpdatedAt: Date | null;
  liveBy: string | null;
};

export type SiteStore = {
  getDoc(key: string): Promise<SiteDoc>;
  // Replaces the draft (null = discard it).
  setDraft(key: string, draft: unknown | null, by: string): Promise<SiteDoc>;
  // Makes `live` the live copy and clears the draft, only if nobody changed the doc since `rev` was read.
  publish(key: string, rev: number, live: unknown, by: string): Promise<SiteDoc | null>;
};
