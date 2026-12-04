import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { FileStorage } from "./storage.ts";

export function diskStorage(dir: string): FileStorage {
  const pathOf = (id: string) => {
    if (!/^[a-f0-9]{24}$/.test(id)) throw new Error("Bad file id.");
    return join(dir, id);
  };
  return {
    async save(id, source, max) {
      await mkdir(dir, { recursive: true });
      const target = pathOf(id);
      const part = target + ".part";
      let size = 0;
      let over = false;
      const counter = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          size += chunk.length;
          if (size > max) {
            over = true;
            cb(new Error("File is too big."));
          } else cb(null, chunk);
        },
      });
      try {
        await pipeline(source, counter, createWriteStream(part));
        // An empty upload is not stored, and a file that was there before stays as it was.
        if (size === 0) {
          await rm(part, { force: true });
          return 0;
        }
        // The file only gets its real name when it is complete, so a half upload is never served.
        await rm(target, { force: true });
        await rename(part, target);
      } catch (err) {
        await rm(part, { force: true });
        if (over) return null;
        throw err;
      }
      return size;
    },
    async open(id) {
      const target = pathOf(id);
      try {
        const info = await stat(target);
        return { stream: createReadStream(target), size: info.size };
      } catch {
        return null;
      }
    },
    async remove(id) {
      await rm(pathOf(id), { force: true });
    },
  };
}
