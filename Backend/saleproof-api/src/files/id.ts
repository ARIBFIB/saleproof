import { randomBytes } from "node:crypto";

// 24 hex letters: also a valid MongoDB id, so the file and its record share one id.
export const newId = (): string => randomBytes(12).toString("hex");

const CONTROL = /[\u0000-\u001f\u007f]/g; // eslint-disable-line no-control-regex -- exactly what is removed here

// File name from the x-file-name header (URL-encoded by the screen). Returns "" when it is not usable.
export function cleanFileName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let name: string;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return "";
  }
  name = name.replace(CONTROL, "").split(/[\\/]/).pop() ?? "";
  name = name.trim().replace(/^\.+/, "");
  return name.length >= 1 && name.length <= 120 ? name : "";
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

// Safe name for public downloads: letters, numbers, dot, dash, underscore. Never repeats a name already used.
export function safeFileName(name: string, used: string[]): string {
  let base = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "");
  if (!base) base = "file";
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  let out = base;
  let n = 2;
  while (used.includes(out)) {
    out = stem + "-" + n + ext;
    n += 1;
  }
  return out;
}
