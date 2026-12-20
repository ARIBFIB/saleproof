import { fileTypeFromBuffer } from "file-type";
import { extOf } from "./id.ts";
import type { FileStorage } from "./storage.ts";

// The Media Library must not trust the file name or the x-file-type header alone.
// This looks at the first bytes of a stored file (its real "magic" signature) and says if it is fine.
const HEAD_BYTES = 4100;

// What a file with this ending must really be. Several names are allowed for one kind (jpg is found as "jpg").
const MUST_BE: Record<string, string[]> = {
  png: ["png", "apng"],
  jpg: ["jpg"],
  jpeg: ["jpg"],
  gif: ["gif"],
  webp: ["webp"],
  pdf: ["pdf"],
};

// Programs. They never belong in the Media Library, whatever the file is called.
const PROGRAMS = ["exe", "elf", "macho", "msi", "lnk", "swf", "wasm"];

// A web page or script in disguise. SVG is allowed to look like this: it is served inside a sandbox.
const PAGE_ANYWHERE = /<\s*(!doctype\s+html|html|script)\b/i;
const PAGE_AT_START = /^\s*(<\s*(!doctype\s+html|html|head|body|script)\b|<\?php|#!\/)/i;

export type Checked = { ok: true; type?: string } | { ok: false; error: string };

async function readHead(files: FileStorage, id: string): Promise<Buffer | null> {
  const f = await files.open(id);
  if (!f) return null;
  const chunks: Buffer[] = [];
  let have = 0;
  try {
    for await (const c of f.stream) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array);
      chunks.push(b);
      have += b.length;
      if (have >= HEAD_BYTES) break;
    }
  } finally {
    f.stream.destroy();
  }
  return Buffer.concat(chunks).subarray(0, HEAD_BYTES);
}

// Looks at the stored file. `type` is only given when the real kind is known: then it replaces the type the visitor sent.
export async function checkContent(files: FileStorage, id: string, name: string): Promise<Checked> {
  const head = await readHead(files, id);
  if (!head) return { ok: false, error: "The file could not be read." };
  const ext = extOf(name);
  const found = await fileTypeFromBuffer(head);

  if (found && PROGRAMS.includes(found.ext)) return { ok: false, error: "Programs are not allowed here." };

  const must = MUST_BE[ext];
  if (must && found && !must.includes(found.ext)) {
    return { ok: false, error: "The file does not match its name (." + ext + "). Check the file and try again." };
  }

  const text = head
    .subarray(0, 1024)
    .toString("utf8")
    .replace(/^\uFEFF/, "");
  if (!found && ext !== "svg") {
    const disguised = must ? PAGE_ANYWHERE.test(text) : PAGE_AT_START.test(text);
    if (disguised) return { ok: false, error: "A web page or script cannot be stored here." };
  }

  return found && must ? { ok: true, type: found.mime } : { ok: true };
}
