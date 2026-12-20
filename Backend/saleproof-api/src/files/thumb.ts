import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import type { FileStorage } from "./storage.ts";

// Small pictures for the Media Library grid, so a page of 24 pictures does not load 24 full photos.
// Made on the first request, then kept in memory (a restart just makes them again). Nothing is written to disk.
const SIZE = 320;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000; // refuses "picture bombs" that are small in bytes but huge when opened
const KEEP = 300; // thumbnails kept in memory (about 10-20 KB each)
const AT_ONCE = 3; // pictures resized at the same moment, so the server stays free for other visitors

// Only real pictures. SVG and anything unknown is refused here (the screen shows its own placeholder or the file).
const PICTURES = ["jpg", "png", "apng", "gif", "webp", "avif"];

const kept = new Map<string, Buffer>();
const making = new Map<string, Promise<Buffer | null | "missing">>();
let running = 0;
const waiting: Array<() => void> = [];

async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await job();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function readAll(files: FileStorage, id: string): Promise<Buffer | null> {
  const f = await files.open(id);
  if (!f) return null;
  const chunks: Buffer[] = [];
  let have = 0;
  try {
    for await (const c of f.stream) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array);
      have += b.length;
      if (have > MAX_INPUT_BYTES) return Buffer.alloc(0);
      chunks.push(b);
    }
  } finally {
    f.stream.destroy();
  }
  return Buffer.concat(chunks);
}

async function build(files: FileStorage, id: string): Promise<Buffer | null | "missing"> {
  const input = await readAll(files, id);
  if (!input) return "missing";
  if (input.length === 0) return null;
  const found = await fileTypeFromBuffer(input);
  if (!found || !PICTURES.includes(found.ext)) return null;
  try {
    return await slot(() =>
      sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
        .rotate() // follow the camera's "which way is up"
        .resize({ width: SIZE, height: SIZE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer(),
    );
  } catch {
    return null; // a broken or too big picture
  }
}

// Returns the thumbnail (WebP), null when the file is not a picture that can be resized, "missing" when there is no file.
export async function makeThumb(files: FileStorage, id: string): Promise<Buffer | null | "missing"> {
  const have = kept.get(id);
  if (have) return have;
  let job = making.get(id);
  if (!job) {
    // Visitors asking for the same picture at the same moment share one job.
    job = build(files, id)
      .then((out) => {
        if (out && out !== "missing") {
          kept.set(id, out);
          if (kept.size > KEEP) kept.delete(kept.keys().next().value as string);
        }
        return out;
      })
      .finally(() => making.delete(id));
    making.set(id, job);
  }
  return job;
}

export function forgetThumb(id: string): void {
  kept.delete(id);
}
