// Reads CSV / TSV text and Excel (.xlsx) files into the same "list of records" the Data Manager already uses.
// No packages: .xlsx is a zip file, opened with the browser's built-in DecompressionStream.

import { MAX_ROWS, type Row } from "@/lib/datasets";

export type ParseOk = { rows: Row[]; note: string };
export type ParseErr = { error: string };

// Sample with Roman Urdu column names, to show that the match step understands them.
export const SAMPLE_CSV = [
  "naam,qeemat,tasveer,category,stock,shehar",
  "Galaxy A15,52000,,Smartphone,14,Rawalpindi",
  "Redmi Note 13,48500,,Smartphone,22,Islamabad",
  "iPhone 13,189000,,Smartphone,5,Lahore",
  'Tecno Spark 20,"31,000",,Smartphone,30,Karachi',
  "Fast Charger 33W,2800,,Accessory,60,Peshawar",
  "Phone Case Clear,650,,Accessory,120,Multan",
  "Earbuds Pro,4200,,Audio,40,Rawalpindi",
].join("\n");

type Cell = string | number | boolean | null;

const DELIM_NAME: Record<string, string> = { ",": "comma", ";": "semicolon", "\t": "tab", "|": "pipe" };
const NO_NUMBER = /phone|mobile|cell|whatsapp|\btel\b|cnic|zip|postal|pincode|barcode|sku/i;

function isBlank(c: Cell | undefined): boolean {
  return c === null || c === undefined || (typeof c === "string" && c.trim() === "");
}

// ---------- CSV ----------

function detectDelimiter(text: string): string {
  const end = text.search(/\r|\n/);
  const line = end === -1 ? text : text.slice(0, end);
  let best = ",";
  let bestN = 0;
  for (const d of [",", ";", "\t", "|"]) {
    let n = 0;
    let quoted = false;
    for (const c of line) {
      if (c === '"') quoted = !quoted;
      else if (!quoted && c === d) n += 1;
    }
    if (n > bestN) {
      best = d;
      bestN = n;
    }
  }
  return best;
}

function splitCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------- grid of cells -> records ----------

function toRows(grid: Cell[][], coerce: boolean): { rows: Row[]; clipped: boolean } | null {
  let h = 0;
  while (h < grid.length && grid[h].every(isBlank)) h += 1;
  if (h >= grid.length) return null;
  const head = grid[h];
  const body = grid.slice(h + 1).filter((r) => !r.every(isBlank));
  if (body.length === 0) return null;

  const width = body.reduce((m, r) => Math.max(m, r.length), head.length);
  const names: string[] = [];
  const cols: number[] = [];
  const seen = new Set<string>();
  for (let c = 0; c < width; c++) {
    const hasHead = !isBlank(head[c]);
    const hasData = body.some((r) => !isBlank(r[c]));
    if (!hasHead && !hasData) continue;
    let name = hasHead ? String(head[c]).trim() : "column_" + (c + 1);
    if (seen.has(name)) {
      let n = 2;
      while (seen.has(name + "_" + n)) n += 1;
      name = name + "_" + n;
    }
    seen.add(name);
    names.push(name);
    cols.push(c);
  }
  if (cols.length === 0) return null;

  const clipped = body.length > MAX_ROWS;
  const rows: Row[] = body.slice(0, MAX_ROWS).map((r) => {
    const o: Row = {};
    cols.forEach((c, i) => {
      const v = r[c];
      o[names[i]] = v === null || v === undefined ? "" : typeof v === "string" ? v.trim() : v;
    });
    return o;
  });

  if (coerce) {
    for (const name of names) {
      if (NO_NUMBER.test(name)) continue;
      const vals = rows.map((r) => r[name]).filter((v): v is string => typeof v === "string" && v !== "");
      if (vals.length === 0) continue;
      if (vals.every((v) => /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) || /^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(v))) {
        for (const r of rows) {
          const v = r[name];
          if (typeof v === "string" && v !== "") r[name] = Number(v.replace(/,/g, ""));
        }
      } else if (vals.every((v) => /^(true|false)$/i.test(v))) {
        for (const r of rows) {
          const v = r[name];
          if (typeof v === "string" && v !== "") r[name] = v.toLowerCase() === "true";
        }
      }
    }
  }
  return { rows, clipped };
}

export function parseCsv(input: string): ParseOk | ParseErr {
  const text = input.replace(/^\uFEFF/, "");
  if (text.trim() === "") return { error: "This file is empty." };
  const delim = detectDelimiter(text);
  const out = toRows(splitCsv(text, delim), true);
  if (!out) return { error: "No records found. The first row must be the column names, followed by at least one row of data." };
  const note = "CSV (" + DELIM_NAME[delim] + " separated), first row used as column names" + (out.clipped ? " (first " + MAX_ROWS + " records kept)" : "");
  return { rows: out.rows, note };
}

// ---------- Excel (.xlsx) ----------

type ZipEntry = { method: number; size: number; offset: number };

function zipEntries(u8: Uint8Array): Map<string, ZipEntry> {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip");
  const count = dv.getUint16(eocd + 10, true);
  let pos = dv.getUint32(eocd + 16, true);
  if (pos === 0xffffffff) throw new Error("zip64");
  const dec = new TextDecoder();
  const map = new Map<string, ZipEntry>();
  for (let n = 0; n < count; n++) {
    if (pos + 46 > u8.length || dv.getUint32(pos, true) !== 0x02014b50) throw new Error("bad zip");
    const method = dv.getUint16(pos + 10, true);
    const size = dv.getUint32(pos + 20, true);
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const offset = dv.getUint32(pos + 42, true);
    const name = dec.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
    map.set(name, { method, size, offset });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

async function inflate(raw: Uint8Array, limit: number): Promise<Uint8Array> {
  const copy = new Uint8Array(raw);
  const stream = new Blob([copy.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      throw new Error("too big");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

const XML_LIMIT = 40 * 1024 * 1024;

async function zipText(u8: Uint8Array, map: Map<string, ZipEntry>, name: string): Promise<string | null> {
  const e = map.get(name);
  if (!e) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error("bad zip");
  const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const raw = u8.subarray(start, start + e.size);
  const bytes = e.method === 0 ? raw : e.method === 8 ? await inflate(raw, XML_LIMIT) : null;
  if (!bytes) throw new Error("unsupported zip");
  return new TextDecoder("utf-8").decode(bytes);
}

function unescapeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function attr(s: string, name: string): string {
  const m = new RegExp("(?:^|\\s)" + name + '="([^"]*)"').exec(s);
  return m ? unescapeXml(m[1]) : "";
}

function textOf(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  const re = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null) out += m[1];
  return unescapeXml(out);
}

function sharedStrings(xml: string | null): string[] {
  if (!xml) return [];
  const out: string[] = [];
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) out.push(textOf(m[1] ?? ""));
  return out;
}

function colIndex(ref: string): number {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

const BUILTIN_DATE = (id: number) => (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);

function dateStyles(xml: string | null): Set<number> {
  const out = new Set<number>();
  if (!xml) return out;
  const custom = new Map<number, string>();
  const nf = /<numFmt\b([^>]*)\/?>/g;
  let m: RegExpExecArray | null;
  while ((m = nf.exec(xml)) !== null) custom.set(Number(attr(m[1], "numFmtId")), attr(m[1], "formatCode"));
  const block = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml);
  if (!block) return out;
  const xf = /<xf\b([^>]*)>/g;
  let i = 0;
  while ((m = xf.exec(block[1])) !== null) {
    const id = Number(attr(m[1], "numFmtId"));
    let isDate = BUILTIN_DATE(id);
    const code = custom.get(id);
    if (code !== undefined) {
      const stripped = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
      isDate = /[dmyhs]/i.test(stripped);
    }
    if (isDate) out.add(i);
    i += 1;
  }
  return out;
}

function serialToText(serial: number): string {
  const ms = Math.round(serial * 86400000);
  const d = new Date(Date.UTC(1899, 11, 30) + ms);
  if (Number.isNaN(d.getTime())) return String(serial);
  const iso = d.toISOString();
  if (serial < 1) return iso.slice(11, 16);
  return Number.isInteger(serial) ? iso.slice(0, 10) : iso.slice(0, 10) + " " + iso.slice(11, 16);
}

function sheetGrid(xml: string, shared: string[], dates: Set<number>): Cell[][] {
  const grid: Cell[][] = [];
  const re = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const ref = attr(m[1], "r");
    const rm = /^([A-Z]+)(\d+)$/.exec(ref);
    if (!rm) continue;
    const r = Number(rm[2]) - 1;
    const c = colIndex(rm[1]);
    if (r > MAX_ROWS + 50 || c > 200) continue;
    const inner = m[2] ?? "";
    const t = attr(m[1], "t");
    const vm = /<v>([\s\S]*?)<\/v>/.exec(inner);
    const v = vm ? vm[1] : "";
    let val: Cell = null;
    if (t === "s") val = shared[Number(v)] ?? "";
    else if (t === "inlineStr") val = textOf(inner);
    else if (t === "str") val = unescapeXml(v);
    else if (t === "b") val = v === "1";
    else if (t === "e") val = "";
    else if (v !== "") {
      const n = Number(v);
      val = Number.isNaN(n) ? unescapeXml(v) : dates.has(Number(attr(m[1], "s") || "0")) ? serialToText(n) : n;
    }
    while (grid.length <= r) grid.push([]);
    const row = grid[r];
    while (row.length <= c) row.push(null);
    row[c] = val;
  }
  return grid;
}

export async function readXlsx(buf: ArrayBuffer): Promise<ParseOk | ParseErr> {
  if (typeof DecompressionStream === "undefined") {
    return { error: "This browser cannot open Excel files here. Save the sheet as CSV and upload that." };
  }
  try {
    const u8 = new Uint8Array(buf);
    const map = zipEntries(u8);
    const wb = await zipText(u8, map, "xl/workbook.xml");
    if (!wb) return { error: "This does not look like an Excel (.xlsx) file." };
    const rels = (await zipText(u8, map, "xl/_rels/workbook.xml.rels")) ?? "";
    const targets = new Map<string, string>();
    const rr = /<Relationship\b([^>]*)\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = rr.exec(rels)) !== null) targets.set(attr(m[1], "Id"), attr(m[1], "Target"));

    const sheets: { name: string; path: string }[] = [];
    const sr = /<sheet\b([^>]*)\/?>/g;
    while ((m = sr.exec(wb)) !== null) {
      const t = targets.get(attr(m[1], "r:id"));
      if (!t) continue;
      sheets.push({ name: attr(m[1], "name"), path: t.startsWith("/") ? t.slice(1) : "xl/" + t });
    }
    if (sheets.length === 0) sheets.push({ name: "Sheet1", path: "xl/worksheets/sheet1.xml" });

    const shared = sharedStrings(await zipText(u8, map, "xl/sharedStrings.xml"));
    const dates = dateStyles(await zipText(u8, map, "xl/styles.xml"));

    for (let i = 0; i < sheets.length; i++) {
      const xml = await zipText(u8, map, sheets[i].path);
      if (!xml) continue;
      const out = toRows(sheetGrid(xml, shared, dates), false);
      if (!out) continue;
      const note =
        'Excel sheet "' + sheets[i].name + '"' + (sheets.length > 1 ? " (" + (i + 1) + " of " + sheets.length + " sheets)" : "") +
        ", first row used as column names" + (out.clipped ? " (first " + MAX_ROWS + " records kept)" : "");
      return { rows: out.rows, note };
    }
    return { error: "No records found. The first row must be the column names, followed by at least one row of data." };
  } catch {
    return { error: "Could not read this Excel file. Save it again as .xlsx (or as CSV) and retry." };
  }
}