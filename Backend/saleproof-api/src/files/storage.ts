import type { Readable } from "node:stream";

// Where uploaded files are kept. Details (name, size...) live in MongoDB, the bytes live here.
// Files are stored under the id of their record (24 hex letters), never under the visitor's file name.
export type FileStorage = {
  // Writes the stream. Returns the number of bytes, or null when it went over `max` (nothing is kept).
  // An empty stream returns 0 and stores nothing (an older file under the same id stays).
  save(id: string, source: Readable, max: number): Promise<number | null>;
  open(id: string): Promise<{ stream: Readable; size: number } | null>;
  remove(id: string): Promise<void>;
};
