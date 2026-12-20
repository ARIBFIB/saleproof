import type { Row } from "@/lib/types";

export function text(v: unknown, max = 200): string {
  let s: string;
  if (v === null || v === undefined) s = "";
  else if (Array.isArray(v)) s = v.map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : String(x))).join(", ");
  else if (typeof v === "object") s = JSON.stringify(v);
  else s = String(v);
  return s.length > max ? s.slice(0, max - 3) + "..." : s;
}

export function money(p: string): string {
  if (p === "" || Number.isNaN(Number(p))) return p;
  return "Rs " + Number(p).toLocaleString("en-US");
}

export function slot(row: Row, map: Record<string, string>, name: string, max = 200): string {
  const k = map[name];
  return k ? text(row[k], max) : "";
}

export function isImage(s: string): boolean {
  return /^https?:\/\//i.test(s) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s);
}
