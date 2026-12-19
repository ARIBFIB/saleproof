// Every time something goes live (or is rolled back), the new live copy is saved here, so an older
// version can be put back. `live` is stored exactly as the site store keeps it.
export type HistoryEntry = { id: string; key: string; live: unknown; by: string; at: Date };

export type HistoryStore = {
  record(key: string, live: unknown, by: string): Promise<HistoryEntry>;
  // Newest first. key = null lists every kind.
  list(key: string | null, limit: number): Promise<HistoryEntry[]>;
  find(id: string): Promise<HistoryEntry | null>;
};
