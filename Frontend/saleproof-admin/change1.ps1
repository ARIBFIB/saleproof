# change39.ps1 - Backend module 5: Media Library API and Downloads API (real file upload)
#
# What it adds (Backend\saleproof-api):
#   Media Library : upload / list / preview / rename / delete   (GET, POST /media ...)
#   Downloads     : add file or link, upload file, edit, on/off, delete   (GET, POST /downloads ...)
#   Publish Center: new downloads wait there like data sets (publish / discard)
#   Uploaded files are kept in the UPLOAD_DIR folder (default: uploads\ inside saleproof-api, not in git).
#
# Safe to run twice. If a file does not look as expected, NOTHING is changed.
# Run:  powershell -ExecutionPolicy Bypass -File .\change39.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find saleproof-api (Code2\Frontend\saleproof-admin -> Code2\Backend\saleproof-api) ----
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$api = $null
foreach ($start in @($here, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $api) {
        $try = Join-Path $d 'Backend\saleproof-api'
        if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $api = $try }
        $d = Split-Path -Parent $d
    }
}
if (-not $api) { Write-Host 'Could not find Backend\saleproof-api. Put this script inside the Code2 folder (for example in Frontend\saleproof-admin).' -ForegroundColor Red; exit 1 }
Write-Host ('Backend: ' + $api) -ForegroundColor Cyan

function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

# ---- 1. new files ----
$files = [ordered]@{}
$files['src\files\storage.ts'] = @'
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

'@
$files['src\files\diskStorage.ts'] = @'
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

'@
$files['src\files\id.ts'] = @'
import { randomBytes } from "node:crypto";

// 24 hex letters: also a valid MongoDB id, so the file and its record share one id.
export const newId = (): string => randomBytes(12).toString("hex");

const CONTROL = /[\u0000-\u001f\u007f]/g;

// File name from the x-file-name header (URL-encoded by the screen). Returns "" when it is not usable.
export function cleanFileName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let name = raw;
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

'@
$files['src\media\store.ts'] = @'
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

'@
$files['src\media\mongoStore.ts'] = @'
import mongoose from "mongoose";
import type { MediaKind, MediaRecord, MediaStats, MediaStore } from "./store.ts";

const mediaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, default: "application/octet-stream" },
    kind: { type: String, enum: ["image", "doc", "other"], default: "other" },
    size: { type: Number, default: 0 },
    createdBy: { type: String, default: null },
  },
  { timestamps: true },
);
mediaSchema.index({ kind: 1, createdAt: -1 });

export const MediaFile = mongoose.model("MediaFile", mediaSchema);

export async function ensureMediaIndexes(): Promise<void> {
  await MediaFile.init();
}

const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Doc = { _id: unknown; name: string; type?: string | null; kind?: string | null; size?: number | null; createdAt?: Date | null; createdBy?: string | null };

function toRecord(d: Doc): MediaRecord {
  return {
    id: String(d._id),
    name: d.name,
    type: d.type ?? "application/octet-stream",
    kind: (d.kind as MediaKind) ?? "other",
    size: d.size ?? 0,
    createdAt: d.createdAt ?? null,
    createdBy: d.createdBy ?? null,
  };
}

export const mongoMediaStore: MediaStore = {
  async listMedia(q) {
    const filter: Record<string, unknown> = {};
    if (q.kind) filter.kind = q.kind;
    if (q.search) filter.name = trusted({ $regex: escapeRegex(q.search), $options: "i" });
    const [docs, total] = await Promise.all([
      MediaFile.find(filter)
        .sort(q.sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      MediaFile.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toRecord(d as Doc)), total };
  },
  async stats(): Promise<MediaStats> {
    const rows = await MediaFile.aggregate<{ _id: string; n: number; bytes: number }>([{ $group: { _id: "$kind", n: { $sum: 1 }, bytes: { $sum: "$size" } } }]);
    const out: MediaStats = { total: 0, images: 0, docs: 0, other: 0, bytes: 0 };
    for (const r of rows) {
      out.total += r.n;
      out.bytes += r.bytes;
      if (r._id === "image") out.images = r.n;
      else if (r._id === "doc") out.docs = r.n;
      else out.other += r.n;
    }
    return out;
  },
  async findMedia(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await MediaFile.findById(id).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async createMedia(input) {
    const doc = await MediaFile.create({ _id: input.id, name: input.name, type: input.type, kind: input.kind, size: input.size, createdBy: input.by });
    return toRecord(doc.toObject() as Doc);
  },
  async renameMedia(id, name) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await MediaFile.findByIdAndUpdate(id, { name }, { returnDocument: "after", runValidators: true }).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async deleteMedia(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await MediaFile.findByIdAndDelete(id).lean()) !== null;
  },
};

'@
$files['src\media\routes.ts'] = @'
import type { FastifyInstance } from "fastify";
import type { Readable } from "node:stream";
import type { FileStorage } from "../files/storage.ts";
import { cleanFileName, extOf, newId } from "../files/id.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import type { MediaKind, MediaRecord, MediaStore } from "./store.ts";

export const MEDIA_MAX_BYTES = 25 * 1024 * 1024;
const SORTS = ["name", "-name", "createdAt", "-createdAt", "size", "-size"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;

// A page or a program must never be stored here: the Media Library is for pictures and documents.
const BLOCKED = ["html", "htm", "xhtml", "js", "mjs", "php", "exe", "msi", "bat", "cmd", "com", "scr", "sh", "ps1", "jar", "apk", "dll"];
const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg"];
const DOC_EXT = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"];

export function kindOf(name: string, type: string): MediaKind {
  if (type.startsWith("image/") || IMAGE_EXT.includes(extOf(name))) return "image";
  if (type === "application/pdf" || DOC_EXT.includes(extOf(name))) return "doc";
  return "other";
}

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Media Library screen uses (id, name, size, kind, date) plus a link to the file.
function view(m: MediaRecord) {
  return { id: m.id, name: m.name, type: m.type, kind: m.kind, size: m.size, date: day(m.createdAt), createdAt: m.createdAt ? m.createdAt.toISOString() : null, url: "/media/" + m.id + "/file" };
}

export async function mediaRoutes(app: FastifyInstance, media: MediaStore, files: FileStorage, guards: Guards): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; kind?: MediaKind } }>(
    "/media",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "-createdAt" },
            search: { type: "string", maxLength: 100 },
            kind: { type: "string", enum: ["image", "doc", "other"] },
          },
        },
      },
    },
    async (req) => {
      const q = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, stats] = await Promise.all([media.listMedia(q), media.stats()]);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), stats, maxBytes: MEDIA_MAX_BYTES };
    },
  );

  // The file itself (for previews). Pictures and PDFs open in the browser, everything else downloads.
  app.get<{ Params: { id: string } }>("/media/:id/file", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const m = await media.findMedia(req.params.id);
    const f = m ? await files.open(m.id) : null;
    if (!m || !f) return reply.status(404).send({ error: "File not found." });
    const inline = m.kind === "image" || m.type === "application/pdf";
    return reply
      .header("content-type", m.type)
      .header("content-length", f.size)
      .header("content-disposition", (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(m.name))
      // A picture such as an SVG may hold scripts. This stops them from running if the file is opened directly.
      .header("content-security-policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
      .send(f.stream);
  });

  app.patch<{ Params: { id: string }; Body: { name: string } }>(
    "/media/:id",
    {
      preValidation: guards.editor,
      schema: { params: idParams, body: { type: "object", required: ["name"], additionalProperties: false, properties: { name: { type: "string", minLength: 1, maxLength: 120 } } } },
    },
    async (req, reply) => {
      const name = cleanFileName(encodeURIComponent(req.body.name));
      if (!name) return reply.status(400).send({ error: "Enter a file name." });
      const old = await media.findMedia(req.params.id);
      if (!old) return reply.status(404).send({ error: "File not found." });
      if (BLOCKED.includes(extOf(name))) return reply.status(400).send({ error: "This kind of file is not allowed here." });
      const m = await media.renameMedia(req.params.id, name);
      if (!m) return reply.status(404).send({ error: "File not found." });
      return { media: view(m) };
    },
  );

  app.delete<{ Params: { id: string } }>("/media/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await media.deleteMedia(req.params.id))) return reply.status(404).send({ error: "File not found." });
    await files.remove(req.params.id);
    return reply.status(204).send();
  });

  // Upload: the request body IS the file. Name in header x-file-name (URL-encoded), type in x-file-type.
  // It lives in its own plugin so the "any body" reader below does not touch other routes.
  await app.register(async (up) => {
    up.addContentTypeParser("*", (_req, payload, done) => done(null, payload));
    up.post(
      "/media",
      // onRequest: the sign-in is checked before one byte of the file is read.
      { onRequest: guards.editor, bodyLimit: MEDIA_MAX_BYTES },
      async (req, reply) => {
        const name = cleanFileName(req.headers["x-file-name"]);
        if (!name) return reply.status(400).send({ error: "Send the file name in the x-file-name header." });
        if (BLOCKED.includes(extOf(name))) return reply.status(400).send({ error: "This kind of file is not allowed here." });
        const declared = Number(req.headers["content-length"] ?? 0);
        if (declared > MEDIA_MAX_BYTES) return reply.status(413).send({ error: "The file is too big (largest is 25 MB)." });
        const rawType = String(req.headers["x-file-type"] ?? "").toLowerCase();
        const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(rawType) && rawType.length <= 100 ? rawType : "application/octet-stream";
        const id = newId();
        const size = await files.save(id, req.body as Readable, MEDIA_MAX_BYTES);
        if (size === null) return reply.status(413).send({ error: "The file is too big (largest is 25 MB)." });
        if (size === 0) return reply.status(400).send({ error: "The file is empty." });
        try {
          const m = await media.createMedia({ id, name, type, kind: kindOf(name, type), size, by: req.user?.email ?? "unknown" });
          return reply.status(201).send({ media: view(m) });
        } catch (err) {
          await files.remove(id);
          throw err;
        }
      },
    );
  });
}

'@
$files['src\downloads\store.ts'] = @'
export const PLATFORMS = ["windows", "android", "ios", "mac", "linux", "archive", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];
export type DownloadSource = "file" | "link";

export type DownloadRecord = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: Platform;
  source: DownloadSource;
  // File mode: the safe name the client site serves it under (public/downloads/<fileName>).
  fileName: string;
  originalName: string;
  type: string;
  size: number;
  // Link mode: the https address.
  url: string;
  // New items start as drafts and go live through Publish Center.
  published: boolean;
  active: boolean;
  createdAt: Date | null;
  publishedAt: Date | null;
};

export type DownloadListQuery = { page: number; limit: number; sort: string; search?: string; platform?: Platform; status?: "draft" | "published" };
export type DownloadStats = { total: number; published: number; drafts: number; active: number; bytes: number };

export class DuplicateFileNameError extends Error {
  constructor() {
    super("That file name is already used.");
  }
}

export type DownloadStore = {
  listDownloads(q: DownloadListQuery): Promise<{ items: DownloadRecord[]; total: number }>;
  stats(): Promise<DownloadStats>;
  findDownload(id: string): Promise<DownloadRecord | null>;
  createDownload(input: { id: string; title: string; desc: string; version: string; source: DownloadSource; platform: Platform; url: string; by: string }): Promise<DownloadRecord>;
  updateDownload(id: string, patch: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean }): Promise<DownloadRecord | null>;
  // Only a draft can get a (new) file. Throws DuplicateFileNameError when the name is taken.
  setFile(id: string, f: { fileName: string; originalName: string; type: string; size: number; platform: Platform }): Promise<DownloadRecord | null>;
  usedFileNames(): Promise<string[]>;
  deleteDownload(id: string): Promise<boolean>;
  // For Publish Center. Only drafts that are complete (a link, or a file that was uploaded).
  listDrafts(): Promise<{ id: string; title: string; hasFile: boolean }[]>;
  publishDrafts(ids: string[]): Promise<number>;
  deleteDrafts(ids: string[]): Promise<string[]>;
  // For the public read API (module 8): published and switched on.
  listLive(): Promise<DownloadRecord[]>;
};

'@
$files['src\downloads\mongoStore.ts'] = @'
import mongoose from "mongoose";
import { DuplicateFileNameError, type DownloadRecord, type DownloadStats, type DownloadStore, type Platform } from "./store.ts";

const downloadSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    desc: { type: String, trim: true, maxlength: 500, default: "" },
    version: { type: String, trim: true, maxlength: 40, default: "" },
    platform: { type: String, enum: ["windows", "android", "ios", "mac", "linux", "archive", "other"], default: "other" },
    source: { type: String, enum: ["file", "link"], required: true },
    // No value (not an empty text) until a file is uploaded, so the unique index ignores items without a file.
    fileName: { type: String, unique: true, sparse: true },
    originalName: { type: String, default: "" },
    type: { type: String, default: "" },
    size: { type: Number, default: 0 },
    url: { type: String, default: "" },
    published: { type: Boolean, default: false },
    publishedAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
    createdBy: { type: String, default: null },
  },
  { timestamps: true },
);
downloadSchema.index({ published: 1, createdAt: -1 });

export const Download = mongoose.model("Download", downloadSchema);

export async function ensureDownloadIndexes(): Promise<void> {
  await Download.init();
}

const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isDuplicate = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;

type Doc = {
  _id: unknown;
  title: string;
  desc?: string | null;
  version?: string | null;
  platform?: string | null;
  source: string;
  fileName?: string | null;
  originalName?: string | null;
  type?: string | null;
  size?: number | null;
  url?: string | null;
  published?: boolean | null;
  active?: boolean | null;
  createdAt?: Date | null;
  publishedAt?: Date | null;
};

function toRecord(d: Doc): DownloadRecord {
  return {
    id: String(d._id),
    title: d.title,
    desc: d.desc ?? "",
    version: d.version ?? "",
    platform: (d.platform as Platform) ?? "other",
    source: d.source === "link" ? "link" : "file",
    fileName: d.fileName ?? "",
    originalName: d.originalName ?? "",
    type: d.type ?? "",
    size: d.size ?? 0,
    url: d.url ?? "",
    published: d.published ?? false,
    active: d.active ?? true,
    createdAt: d.createdAt ?? null,
    publishedAt: d.publishedAt ?? null,
  };
}

const idList = (ids: string[]) => ids.filter((i) => mongoose.isValidObjectId(i));
// A draft that can go live: a link, or a file that has been uploaded. (Checked here, not in the query,
// because the database filter sanitizer removes operators such as $or.)
type Draft = { _id: unknown; title: string; source: string; fileName?: string | null };
const isComplete = (d: Draft) => d.source === "link" || !!d.fileName;
async function completeDrafts(ids?: string[]): Promise<Draft[]> {
  const filter: Record<string, unknown> = { published: false };
  if (ids) filter._id = trusted({ $in: ids });
  const docs = (await Download.find(filter).sort("createdAt _id").select("title source fileName").lean()) as Draft[];
  return docs.filter(isComplete);
}

export const mongoDownloadStore: DownloadStore = {
  async listDownloads(q) {
    const filter: Record<string, unknown> = {};
    if (q.platform) filter.platform = q.platform;
    if (q.status) filter.published = q.status === "published";
    if (q.search) filter.title = trusted({ $regex: escapeRegex(q.search), $options: "i" });
    const [docs, total] = await Promise.all([
      Download.find(filter)
        .sort(q.sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      Download.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toRecord(d as Doc)), total };
  },
  async stats(): Promise<DownloadStats> {
    const rows = await Download.aggregate<{ total: number; published: number; active: number; bytes: number }>([
      { $group: { _id: null, total: { $sum: 1 }, published: { $sum: { $cond: ["$published", 1, 0] } }, active: { $sum: { $cond: ["$active", 1, 0] } }, bytes: { $sum: "$size" } } },
    ]);
    const r = rows[0];
    if (!r) return { total: 0, published: 0, drafts: 0, active: 0, bytes: 0 };
    return { total: r.total, published: r.published, drafts: r.total - r.published, active: r.active, bytes: r.bytes };
  },
  async findDownload(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Download.findById(id).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async createDownload(input) {
    const doc = await Download.create({
      _id: input.id,
      title: input.title,
      desc: input.desc,
      version: input.version,
      source: input.source,
      platform: input.platform,
      url: input.url,
      published: false,
      createdBy: input.by,
    });
    return toRecord(doc.toObject() as Doc);
  },
  async updateDownload(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Download.findByIdAndUpdate(id, patch, { returnDocument: "after", runValidators: true }).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async setFile(id, f) {
    if (!mongoose.isValidObjectId(id)) return null;
    try {
      const d = await Download.findOneAndUpdate(
        { _id: id, source: "file", published: false },
        { fileName: f.fileName, originalName: f.originalName, type: f.type, size: f.size, platform: f.platform },
        { returnDocument: "after", runValidators: true },
      ).lean();
      return d ? toRecord(d as Doc) : null;
    } catch (err) {
      if (isDuplicate(err)) throw new DuplicateFileNameError();
      throw err;
    }
  },
  async usedFileNames() {
    const docs = await Download.find({ source: "file" }).select("fileName").lean();
    return docs.filter((d) => d.fileName).map((d) => String(d.fileName));
  },
  async deleteDownload(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await Download.findByIdAndDelete(id).lean()) !== null;
  },
  async listDrafts() {
    return (await completeDrafts()).map((d) => ({ id: String(d._id), title: d.title, hasFile: d.source === "file" }));
  },
  async publishDrafts(ids) {
    const list = idList(ids);
    if (list.length === 0) return 0;
    const ok = (await completeDrafts(list)).map((d) => String(d._id));
    if (ok.length === 0) return 0;
    const res = await Download.updateMany({ published: false, _id: trusted({ $in: ok }) }, { $set: { published: true, publishedAt: new Date() } });
    return res.modifiedCount;
  },
  async deleteDrafts(ids) {
    const list = idList(ids);
    if (list.length === 0) return [];
    const ok = (await completeDrafts(list)).map((d) => String(d._id));
    if (ok.length === 0) return [];
    await Download.deleteMany({ published: false, _id: trusted({ $in: ok }) });
    return ok;
  },
  async listLive() {
    const docs = await Download.find({ published: true, active: true }).sort("-publishedAt _id").lean();
    return docs.map((d) => toRecord(d as Doc));
  },
};

'@
$files['src\downloads\hook.ts'] = @'
import type { FileStorage } from "../files/storage.ts";
import type { PublishHook } from "../site/hooks.ts";
import type { DownloadStore } from "./store.ts";

export function downloadsHook(downloads: DownloadStore, files: FileStorage): PublishHook {
  return {
    id: "downloads",
    async pending() {
      const n = (await downloads.listDrafts()).length;
      if (n === 0) return null;
      return { title: n + (n === 1 ? " download" : " downloads"), meta: "Downloads Manager - waiting to go live" };
    },
    async publish() {
      await downloads.publishDrafts((await downloads.listDrafts()).map((d) => d.id));
    },
    async discard() {
      const gone = await downloads.deleteDrafts((await downloads.listDrafts()).map((d) => d.id));
      for (const id of gone) await files.remove(id);
    },
  };
}

'@
$files['src\downloads\routes.ts'] = @'
import type { FastifyInstance } from "fastify";
import type { Readable } from "node:stream";
import type { FileStorage } from "../files/storage.ts";
import { cleanFileName, extOf, newId, safeFileName } from "../files/id.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import { DuplicateFileNameError, PLATFORMS, type DownloadRecord, type DownloadStore, type Platform } from "./store.ts";

export const DOWNLOAD_MAX_BYTES = 500 * 1024 * 1024;
const SORTS = ["title", "-title", "createdAt", "-createdAt", "size", "-size"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const URL_PATTERN = "^https?://\\S+$";

const EXTS: Record<Platform, string[]> = {
  windows: ["exe", "msi", "msix", "appx", "bat"],
  android: ["apk", "aab", "xapk"],
  ios: ["ipa"],
  mac: ["dmg", "pkg", "app"],
  linux: ["deb", "rpm", "appimage", "run", "sh", "snap"],
  archive: ["zip", "rar", "7z", "tar", "gz", "tgz"],
  other: [],
};

export function platformOf(name: string): Platform {
  const ext = extOf(name);
  for (const p of PLATFORMS) if (EXTS[p].includes(ext)) return p;
  return "other";
}

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Downloads Manager screen uses, plus hasFile.
function view(d: DownloadRecord) {
  return {
    id: d.id,
    title: d.title,
    desc: d.desc,
    version: d.version,
    platform: d.platform,
    source: d.source,
    fileName: d.fileName,
    originalName: d.originalName,
    size: d.size,
    url: d.url,
    hasFile: d.source === "file" && d.fileName !== "",
    published: d.published,
    publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
    active: d.active,
    created: day(d.createdAt),
    createdAt: d.createdAt ? d.createdAt.toISOString() : null,
  };
}

export async function downloadRoutes(app: FastifyInstance, downloads: DownloadStore, files: FileStorage, guards: Guards): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; platform?: Platform; status?: "draft" | "published" } }>(
    "/downloads",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "-createdAt" },
            search: { type: "string", maxLength: 100 },
            platform: { type: "string", enum: [...PLATFORMS] },
            status: { type: "string", enum: ["draft", "published"] },
          },
        },
      },
    },
    async (req) => {
      const q = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, stats] = await Promise.all([downloads.listDownloads(q), downloads.stats()]);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), stats, maxBytes: DOWNLOAD_MAX_BYTES };
    },
  );

  // Step 1 of a new download: the details. For a file, step 2 is PUT /downloads/:id/file.
  // It starts as a draft and goes live through Publish Center.
  app.post<{ Body: { title: string; desc?: string; version?: string; source: "file" | "link"; url?: string; platform?: Platform } }>(
    "/downloads",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["title", "source"],
          additionalProperties: false,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 120 },
            desc: { type: "string", maxLength: 500 },
            version: { type: "string", maxLength: 40 },
            source: { type: "string", enum: ["file", "link"] },
            url: { type: "string", maxLength: 2000, pattern: URL_PATTERN },
            platform: { type: "string", enum: [...PLATFORMS] },
          },
        },
      },
    },
    async (req, reply) => {
      const b = req.body;
      const title = b.title.trim();
      if (title.length < 2) return reply.status(400).send({ error: "Enter a title (at least 2 characters)." });
      if (b.source === "link" && !b.url) return reply.status(400).send({ error: "The link must start with http:// or https://" });
      if (b.source === "file" && b.url) return reply.status(400).send({ error: "A file download has no link." });
      const d = await downloads.createDownload({
        id: newId(),
        title,
        desc: (b.desc ?? "").trim(),
        version: (b.version ?? "").trim(),
        source: b.source,
        platform: b.source === "link" ? (b.platform ?? "other") : "other",
        url: b.source === "link" ? (b.url ?? "") : "",
        by: req.user?.email ?? "unknown",
      });
      return reply.status(201).send({ download: view(d) });
    },
  );

  app.get<{ Params: { id: string } }>("/downloads/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    if (!d) return reply.status(404).send({ error: "Download not found." });
    return { download: view(d) };
  });

  // Details can be changed any time. A live download keeps its file (a new file means a new download).
  app.patch<{ Params: { id: string }; Body: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean } }>(
    "/downloads/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            title: { type: "string", minLength: 1, maxLength: 120 },
            desc: { type: "string", maxLength: 500 },
            version: { type: "string", maxLength: 40 },
            platform: { type: "string", enum: [...PLATFORMS] },
            url: { type: "string", maxLength: 2000, pattern: URL_PATTERN },
            active: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const current = await downloads.findDownload(req.params.id);
      if (!current) return reply.status(404).send({ error: "Download not found." });
      const b = req.body;
      const patch: { title?: string; desc?: string; version?: string; platform?: Platform; url?: string; active?: boolean } = {};
      if (b.title !== undefined) {
        patch.title = b.title.trim();
        if (patch.title.length < 2) return reply.status(400).send({ error: "Enter a title (at least 2 characters)." });
      }
      if (b.desc !== undefined) patch.desc = b.desc.trim();
      if (b.version !== undefined) patch.version = b.version.trim();
      if (b.active !== undefined) patch.active = b.active;
      if (b.url !== undefined) {
        if (current.source !== "link") return reply.status(400).send({ error: "Only a link download has a link." });
        patch.url = b.url;
      }
      // The platform of a file comes from its file name, so it is only set by hand for a link.
      if (b.platform !== undefined) {
        if (current.source !== "link") return reply.status(400).send({ error: "The platform of a file comes from the file." });
        patch.platform = b.platform;
      }
      const d = await downloads.updateDownload(req.params.id, patch);
      if (!d) return reply.status(404).send({ error: "Download not found." });
      return { download: view(d) };
    },
  );

  app.delete<{ Params: { id: string } }>("/downloads/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    if (!d || !(await downloads.deleteDownload(req.params.id))) return reply.status(404).send({ error: "Download not found." });
    if (d.source === "file") await files.remove(d.id);
    return reply.status(204).send();
  });

  // The file (for the admin to check what was uploaded). Always downloaded, never opened in the browser.
  app.get<{ Params: { id: string } }>("/downloads/:id/file", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const d = await downloads.findDownload(req.params.id);
    const f = d && d.source === "file" ? await files.open(d.id) : null;
    if (!d || !f) return reply.status(404).send({ error: "File not found." });
    return reply
      .header("content-type", "application/octet-stream")
      .header("content-length", f.size)
      .header("content-disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(d.originalName || d.fileName))
      .send(f.stream);
  });

  // Step 2: the request body IS the file. Name in header x-file-name (URL-encoded), type in x-file-type.
  await app.register(async (up) => {
    up.addContentTypeParser("*", (_req, payload, done) => done(null, payload));
    up.put<{ Params: { id: string } }>(
      "/downloads/:id/file",
      { onRequest: guards.editor, bodyLimit: DOWNLOAD_MAX_BYTES, schema: { params: idParams } },
      async (req, reply) => {
        const original = cleanFileName(req.headers["x-file-name"]);
        if (!original) return reply.status(400).send({ error: "Send the file name in the x-file-name header." });
        const d = await downloads.findDownload(req.params.id);
        if (!d) return reply.status(404).send({ error: "Download not found." });
        if (d.source !== "file") return reply.status(400).send({ error: "This download is a link, not a file." });
        if (d.published) return reply.status(409).send({ error: "A live download keeps its file. Add a new download for a new version." });
        const declared = Number(req.headers["content-length"] ?? 0);
        if (declared > DOWNLOAD_MAX_BYTES) return reply.status(413).send({ error: "The file is too big (largest is 500 MB)." });
        const rawType = String(req.headers["x-file-type"] ?? "").toLowerCase();
        const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(rawType) && rawType.length <= 100 ? rawType : "application/octet-stream";
        const size = await files.save(d.id, req.body as Readable, DOWNLOAD_MAX_BYTES);
        if (size === null) return reply.status(413).send({ error: "The file is too big (largest is 500 MB)." });
        if (size === 0) return reply.status(400).send({ error: "The file is empty." });
        // Two uploads with the same name at the same moment: the second one tries again with a new name.
        for (let attempt = 0; attempt < 3; attempt++) {
          const used = (await downloads.usedFileNames()).filter((n) => n !== d.fileName);
          try {
            const saved = await downloads.setFile(d.id, { fileName: safeFileName(original, used), originalName: original, type, size, platform: platformOf(original) });
            if (!saved) {
              await files.remove(d.id);
              return reply.status(409).send({ error: "A live download keeps its file. Add a new download for a new version." });
            }
            return { download: view(saved) };
          } catch (err) {
            if (!(err instanceof DuplicateFileNameError)) throw err;
          }
        }
        return reply.status(409).send({ error: "Could not find a free file name. Try again." });
      },
    );
  });
}

'@
$files['src\site\hooks.ts'] = @'
// A module that keeps its own drafts (like Data Manager and Downloads) joins Publish Center with one of these.
// siteRoutes asks each hook what is waiting, and publishes or throws away its drafts together with the rest.
export type PublishHook = {
  id: string;
  pending(): Promise<{ title: string; meta: string } | null>;
  publish(): Promise<void>;
  discard(): Promise<void>;
};

// Every scope name Publish Center accepts besides content, theme and datasets. A new module adds its name here.
export const HOOK_IDS = ["downloads"];

'@
$files['tests\helpers\fileMemory.mjs'] = @'
import { DuplicateFileNameError } from "../../src/downloads/store.ts";

// In-memory versions of file storage, media store and downloads store, same behaviour as the real ones.
export function memoryFiles() {
  const blobs = new Map();
  return {
    blobs,
    store: {
      save: async (id, source, max) => {
        const chunks = [];
        let size = 0;
        for await (const c of source) {
          size += c.length;
          if (size > max) return null;
          chunks.push(c);
        }
        if (size === 0) return 0;
        blobs.set(id, Buffer.concat(chunks));
        return size;
      },
      open: async (id) => {
        const b = blobs.get(id);
        if (!b) return null;
        const { Readable } = await import("node:stream");
        return { stream: Readable.from([b]), size: b.length };
      },
      remove: async (id) => void blobs.delete(id),
    },
  };
}

const sorter = (q) => {
  const desc = q.sort.startsWith("-");
  const key = q.sort.replace("-", "");
  return (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1);
};

export function memoryMedia() {
  const items = new Map();
  let n = 0;
  return {
    items,
    store: {
      listMedia: async (q) => {
        let list = [...items.values()];
        if (q.kind) list = list.filter((m) => m.kind === q.kind);
        if (q.search) list = list.filter((m) => m.name.toLowerCase().includes(q.search.toLowerCase()));
        list.sort(sorter(q));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      stats: async () => {
        const all = [...items.values()];
        return {
          total: all.length,
          images: all.filter((m) => m.kind === "image").length,
          docs: all.filter((m) => m.kind === "doc").length,
          other: all.filter((m) => m.kind === "other").length,
          bytes: all.reduce((s, m) => s + m.size, 0),
        };
      },
      findMedia: async (id) => items.get(id) ?? null,
      createMedia: async (i) => {
        const rec = { id: i.id, name: i.name, type: i.type, kind: i.kind, size: i.size, createdAt: new Date(Date.now() + ++n), createdBy: i.by };
        items.set(i.id, rec);
        return { ...rec };
      },
      renameMedia: async (id, name) => (items.has(id) ? Object.assign(items.get(id), { name }) : null),
      deleteMedia: async (id) => items.delete(id),
    },
  };
}

export function memoryDownloads() {
  const items = new Map();
  let n = 0;
  const complete = (d) => !d.published && (d.source === "link" || d.fileName !== "");
  return {
    items,
    store: {
      listDownloads: async (q) => {
        let list = [...items.values()];
        if (q.platform) list = list.filter((d) => d.platform === q.platform);
        if (q.status) list = list.filter((d) => d.published === (q.status === "published"));
        if (q.search) list = list.filter((d) => d.title.toLowerCase().includes(q.search.toLowerCase()));
        list.sort(sorter(q));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      stats: async () => {
        const all = [...items.values()];
        const published = all.filter((d) => d.published).length;
        return { total: all.length, published, drafts: all.length - published, active: all.filter((d) => d.active).length, bytes: all.reduce((s, d) => s + d.size, 0) };
      },
      findDownload: async (id) => (items.has(id) ? { ...items.get(id) } : null),
      createDownload: async (i) => {
        const rec = {
          id: i.id, title: i.title, desc: i.desc, version: i.version, platform: i.platform, source: i.source,
          fileName: "", originalName: "", type: "", size: 0, url: i.url, published: false, active: true,
          createdAt: new Date(Date.now() + ++n), publishedAt: null,
        };
        items.set(i.id, rec);
        return { ...rec };
      },
      updateDownload: async (id, p) => (items.has(id) ? { ...Object.assign(items.get(id), p) } : null),
      setFile: async (id, f) => {
        const d = items.get(id);
        if (!d || d.source !== "file" || d.published) return null;
        if ([...items.values()].some((x) => x.id !== id && x.fileName === f.fileName)) throw new DuplicateFileNameError();
        return { ...Object.assign(d, f) };
      },
      usedFileNames: async () => [...items.values()].filter((d) => d.fileName).map((d) => d.fileName),
      deleteDownload: async (id) => items.delete(id),
      listDrafts: async () => [...items.values()].filter(complete).map((d) => ({ id: d.id, title: d.title, hasFile: d.source === "file" })),
      publishDrafts: async (ids) => {
        let c = 0;
        for (const id of ids) if (items.has(id) && complete(items.get(id))) { Object.assign(items.get(id), { published: true, publishedAt: new Date() }); c++; }
        return c;
      },
      deleteDrafts: async (ids) => {
        const gone = ids.filter((id) => items.has(id) && complete(items.get(id)));
        for (const id of gone) items.delete(id);
        return gone;
      },
      listLive: async () => [...items.values()].filter((d) => d.published && d.active),
    },
  };
}

'@
$files['tests\files.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { diskStorage } from "../src/files/diskStorage.ts";
import { cleanFileName, safeFileName } from "../src/files/id.ts";

const ID = "a".repeat(24);

test("disk storage: save, open, replace, too big, remove, bad id", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sp-files-"));
  try {
    const st = diskStorage(join(dir, "nested"));
    assert.equal(await st.save(ID, Readable.from([Buffer.from("hello "), Buffer.from("world")]), 100), 11);
    const f = await st.open(ID);
    assert.equal(f.size, 11);
    const chunks = [];
    for await (const c of f.stream) chunks.push(c);
    assert.equal(Buffer.concat(chunks).toString(), "hello world");
    assert.equal(await st.save(ID, Readable.from([Buffer.from("new")]), 100), 3, "replaced");
    assert.equal((await readFile(join(dir, "nested", ID))).toString(), "new");
    assert.equal(await st.save(ID, Readable.from([]), 100), 0, "empty is not stored");
    assert.equal((await readFile(join(dir, "nested", ID))).toString(), "new", "old file stays");
    assert.equal(await st.save("b".repeat(24), Readable.from([Buffer.alloc(50)]), 10), null, "too big");
    assert.deepEqual((await readdir(join(dir, "nested"))).sort(), [ID], "no half file is left behind");
    await st.remove(ID);
    assert.equal(await st.open(ID), null);
    await st.remove(ID);
    await assert.rejects(() => st.save("../evil", Readable.from([Buffer.from("x")]), 10));
    await assert.rejects(() => st.open("../../etc/passwd"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("file names: cleaned, safe, never repeated", () => {
  assert.equal(cleanFileName(encodeURIComponent("my photo.png")), "my photo.png");
  assert.equal(cleanFileName(encodeURIComponent("C:\\Users\\x\\a.png")), "a.png");
  assert.equal(cleanFileName(encodeURIComponent("../../etc/passwd")), "passwd");
  assert.equal(cleanFileName(encodeURIComponent(".htaccess")), "htaccess");
  assert.equal(cleanFileName(undefined), "");
  assert.equal(cleanFileName("%E0%A4%A"), "", "broken encoding");
  assert.equal(cleanFileName("a".repeat(121)), "");
  assert.equal(safeFileName("My App (v1).apk", []), "My-App-v1-.apk");
  assert.equal(safeFileName("app.apk", ["app.apk", "app-2.apk"]), "app-3.apk");
  assert.equal(safeFileName("...", []), "file");
});

'@
$files['tests\media.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const md = memoryMedia();
  const dl = memoryDownloads();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, media: md.store, downloads: dl.store, files: fm.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const up = (h, name, body, type = "image/png", extra = {}) =>
    app.inject({ method: "POST", url: "/media", headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type, ...extra }, payload: body });
  return { app, fm, md, call, up, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("media: sign-in needed, Viewer reads only, 401 before the body is read", async () => {
  const { app, call, up, viewer, editor } = await setup();
  assert.equal((await call("GET", "/media")).statusCode, 401);
  assert.equal((await call("GET", "/media", viewer)).statusCode, 200);
  assert.equal((await up({}, "a.png", Buffer.from("x"))).statusCode, 401);
  assert.equal((await up(viewer, "a.png", Buffer.from("x"))).statusCode, 403);
  assert.equal((await call("PATCH", "/media/" + "e".repeat(24), viewer, { name: "n.png" })).statusCode, 403);
  assert.equal((await call("DELETE", "/media/" + "e".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("GET", "/media/" + "e".repeat(24) + "/file")).statusCode, 401);
  assert.equal((await up(editor, "a.png", Buffer.from("x"))).statusCode, 201);
  await app.close();
});

test("media upload: file kept, kind and type found, bad input refused", async () => {
  const { app, fm, md, up, call, editor } = await setup();
  const png = Buffer.from([137, 80, 78, 71, 1, 2, 3]);
  const r = await up(editor, "Shop Front.PNG", png);
  assert.equal(r.statusCode, 201);
  const m = r.json().media;
  assert.equal(m.name, "Shop Front.PNG");
  assert.equal(m.kind, "image");
  assert.equal(m.size, 7);
  assert.equal(m.url, "/media/" + m.id + "/file");
  assert.deepEqual(fm.blobs.get(m.id), png);
  assert.equal(md.items.get(m.id).createdBy, "ed@x.com");
  assert.equal((await up(editor, "price list.pdf", Buffer.from("%PDF"), "application/pdf")).json().media.kind, "doc");
  assert.equal((await up(editor, "data.bin", Buffer.from("zz"), "")).json().media.kind, "other");
  assert.equal((await up(editor, "weird", Buffer.from("zz"), "TEXT/Plain")).json().media.type, "text/plain");
  // refused
  assert.equal((await up(editor, "a.png", Buffer.alloc(0))).statusCode, 400, "empty");
  assert.equal((await app.inject({ method: "POST", url: "/media", headers: { ...editor, "content-type": "application/octet-stream" }, payload: Buffer.from("x") })).statusCode, 400, "no name");
  for (const bad of ["x.html", "x.JS", "setup.exe", "run.ps1", "x.php"]) assert.equal((await up(editor, bad, Buffer.from("x"))).statusCode, 400, bad);
  assert.equal((await up(editor, "big.png", Buffer.from("x"), "image/png", { "content-length": String(26 * 1024 * 1024) })).statusCode, 413);
  assert.equal((await call("GET", "/media?limit=100", editor)).json().total, 4, "nothing extra was stored");
  assert.equal(fm.blobs.size, 4, "no stray files");
  await app.close();
});

test("media list: counts, filters, search, sort, pages", async () => {
  const { app, up, call, editor } = await setup();
  await up(editor, "b-banner.jpg", Buffer.alloc(300), "image/jpeg");
  await up(editor, "a-logo.png", Buffer.alloc(100), "image/png");
  await up(editor, "terms.pdf", Buffer.alloc(200), "application/pdf");
  const list = async (qs) => (await call("GET", "/media" + qs, editor)).json();
  const all = await list("");
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, images: 2, docs: 1, other: 0, bytes: 600 });
  assert.equal(all.maxBytes, 25 * 1024 * 1024);
  assert.equal(all.items[0].name, "terms.pdf", "newest first");
  assert.equal((await list("?kind=image")).total, 2);
  assert.equal((await list("?search=LOGO")).total, 1);
  assert.equal((await list("?search=.*")).total, 0);
  assert.deepEqual((await list("?sort=name")).items.map((x) => x.name), ["a-logo.png", "b-banner.jpg", "terms.pdf"]);
  assert.equal((await list("?sort=-size")).items[0].name, "b-banner.jpg");
  assert.equal((await list("?limit=2&page=2")).items.length, 1);
  assert.equal((await call("GET", "/media?kind=video", editor)).statusCode, 400);
  assert.equal((await call("GET", "/media?sort=password", editor)).statusCode, 400);
  await app.close();
});

test("media file: served with safe headers, 404 for unknown, rename, delete removes the file", async () => {
  const { app, fm, up, call, editor, viewer } = await setup();
  const img = (await up(editor, "logo.svg", Buffer.from("<svg/>"), "image/svg+xml")).json().media;
  const doc = (await up(editor, "notes.txt", Buffer.from("hello"), "text/plain")).json().media;
  const f1 = await call("GET", img.url, viewer);
  assert.equal(f1.statusCode, 200);
  assert.equal(f1.body, "<svg/>");
  assert.equal(f1.headers["content-type"], "image/svg+xml");
  assert.match(f1.headers["content-disposition"], /^inline/);
  assert.match(f1.headers["content-security-policy"], /^sandbox/);
  assert.equal(f1.headers["x-content-type-options"], "nosniff");
  assert.match((await call("GET", doc.url, viewer)).headers["content-disposition"], /^attachment/);
  assert.equal((await call("GET", "/media/" + "e".repeat(24) + "/file", viewer)).statusCode, 404);
  assert.equal((await call("GET", "/media/not-an-id/file", viewer)).statusCode, 400);
  // rename
  const ren = await call("PATCH", "/media/" + img.id, editor, { name: "new logo.svg" });
  assert.equal(ren.json().media.name, "new logo.svg");
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "evil.html" })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "   " })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "a.svg", extra: 1 })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + "e".repeat(24), editor, { name: "a.png" })).statusCode, 404);
  // delete
  assert.equal((await call("DELETE", "/media/" + img.id, editor)).statusCode, 204);
  assert.equal(fm.blobs.has(img.id), false);
  assert.equal(fm.blobs.has(doc.id), true);
  assert.equal((await call("DELETE", "/media/" + img.id, editor)).statusCode, 404);
  assert.equal((await call("GET", img.url, editor)).statusCode, 404);
  await app.close();
});

'@
$files['tests\downloads.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const dl = memoryDownloads();
  const site = memorySite();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, site: site.store, media: memoryMedia().store, downloads: dl.store, files: fm.store },
  );
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const put = (h, id, name, body, extra = {}) =>
    app.inject({ method: "PUT", url: "/downloads/" + id + "/file", headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), ...extra }, payload: body });
  const addFile = async (h, title, name, body = Buffer.from("MZ-binary")) => {
    const d = (await call("POST", "/downloads", h, { title, version: "1.0", source: "file" })).json().download;
    const r = await put(h, d.id, name, body);
    return { id: d.id, res: r };
  };
  return { app, fm, dl, call, put, addFile, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("downloads: sign-in needed; Viewer reads only", async () => {
  const { app, call, put, viewer, editor } = await setup();
  assert.equal((await call("GET", "/downloads")).statusCode, 401);
  assert.equal((await call("GET", "/downloads", viewer)).statusCode, 200);
  assert.equal((await call("POST", "/downloads", {}, { nonsense: 1 })).statusCode, 401, "401 before 400");
  assert.equal((await call("POST", "/downloads", viewer, { title: "App", source: "file" })).statusCode, 403);
  assert.equal((await put({}, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 401);
  assert.equal((await put(viewer, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 403);
  assert.equal((await call("PATCH", "/downloads/" + "e".repeat(24), viewer, { active: false })).statusCode, 403);
  assert.equal((await call("DELETE", "/downloads/" + "e".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("POST", "/downloads", editor, { title: "App", source: "file" })).statusCode, 201);
  await app.close();
});

test("download create: starts as draft, link needs a real web address, input checked", async () => {
  const { app, call, editor } = await setup();
  const f = await call("POST", "/downloads", editor, { title: "  Desktop app  ", desc: " For shops ", version: "1.2.0", source: "file" });
  assert.equal(f.statusCode, 201);
  const d = f.json().download;
  assert.deepEqual([d.title, d.desc, d.version, d.source, d.published, d.active, d.hasFile, d.platform], ["Desktop app", "For shops", "1.2.0", "file", false, true, false, "other"]);
  const l = await call("POST", "/downloads", editor, { title: "Play Store", source: "link", url: "https://play.google.com/store/apps/details?id=x", platform: "android" });
  assert.equal(l.statusCode, 201);
  assert.equal(l.json().download.platform, "android");
  assert.equal(l.json().download.hasFile, false);
  for (const bad of [
    { title: "A", source: "file" },
    { title: "Ok name", source: "other" },
    { title: "Ok name", source: "link" },
    { title: "Ok name", source: "link", url: "javascript:alert(1)" },
    { title: "Ok name", source: "link", url: "ftp://x.com/a" },
    { title: "Ok name", source: "link", url: "https://x.com/a b" },
    { title: "Ok name", source: "file", url: "https://x.com/a" },
    { title: "Ok name", source: "file", platform: "dos" },
    { title: "Ok name", source: "file", extra: 1 },
  ]) assert.equal((await call("POST", "/downloads", editor, bad)).statusCode, 400, JSON.stringify(bad));
  assert.equal((await call("GET", "/downloads/" + d.id, editor)).json().download.title, "Desktop app");
  assert.equal((await call("GET", "/downloads/" + "e".repeat(24), editor)).statusCode, 404);
  await app.close();
});

test("download file upload: safe unique name, platform from the file, replace, limits", async () => {
  const { app, fm, call, put, editor } = await setup();
  const d = (await call("POST", "/downloads", editor, { title: "Desktop app", source: "file" })).json().download;
  const r = await put(editor, d.id, "My App (v1).exe", Buffer.from("MZ12345"), { "x-file-type": "application/x-msdownload" });
  assert.equal(r.statusCode, 200);
  const x = r.json().download;
  assert.deepEqual([x.fileName, x.originalName, x.size, x.platform, x.hasFile], ["My-App-v1-.exe", "My App (v1).exe", 7, "windows", true]);
  assert.equal(fm.blobs.get(d.id).toString(), "MZ12345");
  // a second item with the same file name gets another name
  const two = (await call("POST", "/downloads", editor, { title: "Copy", source: "file" })).json().download;
  assert.equal((await put(editor, two.id, "My App (v1).exe", Buffer.from("zz"))).json().download.fileName, "My-App-v1--2.exe");
  // replacing the file of the same draft keeps its own name free
  const again = await put(editor, d.id, "My App (v1).exe", Buffer.from("MZ-new"));
  assert.equal(again.json().download.fileName, "My-App-v1-.exe");
  assert.equal(fm.blobs.get(d.id).toString(), "MZ-new");
  assert.equal((await put(editor, two.id, "app.apk", Buffer.from("zz"))).json().download.platform, "android");
  // refused
  assert.equal((await put(editor, d.id, "a.exe", Buffer.alloc(0))).statusCode, 400, "empty");
  assert.equal((await app.inject({ method: "PUT", url: "/downloads/" + d.id + "/file", headers: { ...editor, "content-type": "application/octet-stream" }, payload: Buffer.from("x") })).statusCode, 400, "no name");
  assert.equal((await put(editor, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 404);
  assert.equal((await put(editor, d.id, "a.exe", Buffer.from("x"), { "content-length": String(501 * 1024 * 1024) })).statusCode, 413);
  const link = (await call("POST", "/downloads", editor, { title: "A link", source: "link", url: "https://x.com/a" })).json().download;
  assert.equal((await put(editor, link.id, "a.exe", Buffer.from("x"))).statusCode, 400, "a link has no file");
  assert.equal(fm.blobs.get(d.id).toString(), "MZ-new", "a refused empty upload leaves the old file");
  await app.close();
});

test("download file: sent as attachment, 404 when there is none", async () => {
  const { app, call, addFile, editor, viewer } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe", Buffer.from("MZ-binary"));
  const f = await call("GET", "/downloads/" + id + "/file", viewer);
  assert.equal(f.statusCode, 200);
  assert.equal(f.body, "MZ-binary");
  assert.match(f.headers["content-disposition"], /^attachment/);
  assert.equal(f.headers["content-type"], "application/octet-stream");
  const none = (await call("POST", "/downloads", editor, { title: "No file yet", source: "file" })).json().download;
  assert.equal((await call("GET", "/downloads/" + none.id + "/file", viewer)).statusCode, 404);
  await app.close();
});

test("download edit: details, link, on / off; platform and link rules", async () => {
  const { app, call, addFile, editor } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  const p = await call("PATCH", "/downloads/" + id, editor, { title: " Desktop app 2 ", desc: "New", version: "2.0", active: false });
  assert.deepEqual([p.json().download.title, p.json().download.desc, p.json().download.version, p.json().download.active], ["Desktop app 2", "New", "2.0", false]);
  assert.equal((await call("PATCH", "/downloads/" + link.id, editor, { url: "https://y.com/b", platform: "ios" })).json().download.url, "https://y.com/b");
  assert.equal((await call("GET", "/downloads/" + link.id, editor)).json().download.platform, "ios");
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { url: "https://y.com/b" })).statusCode, 400, "file has no link");
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { platform: "ios" })).statusCode, 400, "file platform comes from the file");
  assert.equal((await call("PATCH", "/downloads/" + link.id, editor, { url: "javascript:x" })).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { title: "x" })).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + id, editor, {})).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + "e".repeat(24), editor, { active: true })).statusCode, 404);
  await app.close();
});

test("download list: counts, filters, search, sort, pages", async () => {
  const { app, call, addFile, editor } = await setup();
  await addFile(editor, "Zeta tool", "zeta.zip", Buffer.alloc(300));
  await addFile(editor, "Alpha app", "alpha.apk", Buffer.alloc(100));
  await call("POST", "/downloads", editor, { title: "Store page", source: "link", url: "https://x.com/s", platform: "ios" });
  const list = async (qs) => (await call("GET", "/downloads" + qs, editor)).json();
  const all = await list("");
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, published: 0, drafts: 3, active: 3, bytes: 400 });
  assert.equal(all.items[0].title, "Store page", "newest first");
  assert.equal((await list("?platform=android")).total, 1);
  assert.equal((await list("?status=published")).total, 0);
  assert.equal((await list("?search=ALPHA")).total, 1);
  assert.equal((await list("?search=.*")).total, 0);
  assert.deepEqual((await list("?sort=title")).items.map((x) => x.title), ["Alpha app", "Store page", "Zeta tool"]);
  assert.equal((await list("?sort=-size")).items[0].title, "Zeta tool");
  assert.equal((await list("?limit=2&page=2")).items.length, 1);
  assert.equal((await call("GET", "/downloads?platform=dos", editor)).statusCode, 400);
  await app.close();
});

test("download delete: record and file removed", async () => {
  const { app, fm, call, addFile, editor } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  assert.equal(fm.blobs.has(id), true);
  assert.equal((await call("DELETE", "/downloads/" + id, editor)).statusCode, 204);
  assert.equal(fm.blobs.has(id), false);
  assert.equal((await call("DELETE", "/downloads/" + link.id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/downloads/" + id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/downloads", editor)).json().total, 0);
  await app.close();
});

test("publish center: complete downloads wait, publish, live file is locked, discard removes files", async () => {
  const { app, fm, call, put, addFile, editor } = await setup();
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409, "nothing waiting");
  const a = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  const empty = (await call("POST", "/downloads", editor, { title: "Not ready", source: "file" })).json().download;
  const pending = (await call("GET", "/publish/pending", editor)).json();
  assert.deepEqual(pending.items, [{ id: "downloads", title: "2 downloads", meta: "Downloads Manager - waiting to go live" }], "a file that was not uploaded does not wait");
  // discard only downloads
  const b = await addFile(editor, "Second file", "second.zip");
  assert.deepEqual((await call("POST", "/publish/discard", editor, { scopes: ["downloads"] })).json(), { discarded: ["downloads"] });
  assert.equal(fm.blobs.has(a.id), false);
  assert.equal(fm.blobs.has(b.id), false);
  assert.equal((await call("GET", "/downloads/" + link.id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/downloads/" + empty.id, editor)).statusCode, 200, "incomplete draft stays");
  // publish
  const c = await addFile(editor, "Third file", "third.apk");
  await call("POST", "/downloads", editor, { title: "Store 2", source: "link", url: "https://x.com/b" });
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["downloads"] })).json(), { published: ["downloads"] });
  const live = (await call("GET", "/downloads?status=published", editor)).json();
  assert.equal(live.total, 2);
  assert.ok(live.items[0].publishedAt);
  assert.deepEqual((await call("GET", "/downloads", editor)).json().stats, { total: 3, published: 2, drafts: 1, active: 3, bytes: 9 });
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409);
  // a live download keeps its file but its details can change
  assert.equal((await put(editor, c.id, "other.apk", Buffer.from("zz"))).statusCode, 409);
  assert.equal(fm.blobs.get(c.id).toString(), "MZ-binary");
  assert.equal((await call("PATCH", "/downloads/" + c.id, editor, { active: false })).statusCode, 200);
  assert.equal((await call("POST", "/publish", editor, { scopes: ["nonsense"] })).statusCode, 400);
  await app.close();
});

'@
$files['tests\db-files.test.mjs'] = @'
// Real database test for Media Library and Downloads. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and a throw-away upload folder, and cleans up at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { Download, ensureDownloadIndexes, mongoDownloadStore } from "../src/downloads/mongoStore.ts";
import { diskStorage } from "../src/files/diskStorage.ts";
import { ensureMediaIndexes, MediaFile, mongoMediaStore } from "../src/media/mongoStore.ts";
import { ensureSiteIndexes, mongoSiteStore } from "../src/site/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
let app;
let h;
let dir;

before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "sp-db-files-"));
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureSiteIndexes();
  await ensureMediaIndexes();
  await ensureDownloadIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: pingDb, store: mongoStore, admin: mongoStore, site: mongoSiteStore, media: mongoMediaStore, downloads: mongoDownloadStore, files: diskStorage(dir) },
  );
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  try {
    await app.close();
    for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  } finally {
    await closeDb();
    await rm(dir, { recursive: true, force: true });
  }
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
const upload = (method, url, name, body, type = "application/octet-stream") =>
  app.inject({ method, url, headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type }, payload: body });

test("database media: indexes, upload, file on disk, list, stats, rename, delete", { skip }, async () => {
  const idx = Object.keys(await MediaFile.collection.indexInformation());
  assert.ok(idx.includes("kind_1_createdAt_-1"));
  const png = Buffer.from([137, 80, 78, 71, 1, 2, 3, 4]);
  const r = await upload("POST", "/media", "Shop Front.png", png, "image/png");
  assert.equal(r.statusCode, 201);
  const m = r.json().media;
  assert.deepEqual(await readdir(dir), [m.id]);
  const f = await call("GET", m.url, h);
  assert.equal(f.statusCode, 200);
  assert.deepEqual(f.rawPayload, png);
  assert.equal(f.headers["content-type"], "image/png");
  await upload("POST", "/media", "price-list.pdf", Buffer.from("%PDF-1.4"), "application/pdf");
  const all = (await call("GET", "/media", h)).json();
  assert.equal(all.total, 2);
  assert.deepEqual(all.stats, { total: 2, images: 1, docs: 1, other: 0, bytes: 16 });
  assert.equal((await call("GET", "/media?kind=doc", h)).json().items[0].name, "price-list.pdf");
  assert.equal((await call("GET", "/media?search=.*", h)).json().total, 0, "regex characters are plain text");
  assert.equal((await call("GET", "/media?search=shop", h)).json().total, 1);
  assert.equal((await call("PATCH", "/media/" + m.id, h, { name: "front.png" })).json().media.name, "front.png");
  assert.equal((await call("DELETE", "/media/" + m.id, h)).statusCode, 204);
  assert.equal(await MediaFile.countDocuments(), 1);
  assert.equal((await readdir(dir)).length, 1, "the file is removed with the record");
  assert.equal((await call("GET", m.url, h)).statusCode, 404);
});

test("database downloads: file name index, upload, unique names, publish, discard", { skip }, async () => {
  const idx = Object.keys(await Download.collection.indexInformation());
  assert.ok(idx.includes("fileName_1"));
  const make = async (title, name, body = "MZ-data") => {
    const d = (await call("POST", "/downloads", h, { title, version: "1.0", source: "file" })).json().download;
    const r = await upload("PUT", "/downloads/" + d.id + "/file", name, Buffer.from(body));
    assert.equal(r.statusCode, 200);
    return r.json().download;
  };
  const a = await make("Desktop app", "setup.exe");
  const b = await make("Desktop copy", "setup.exe");
  assert.deepEqual([a.fileName, b.fileName], ["setup.exe", "setup-2.exe"]);
  assert.equal(a.platform, "windows");
  // two items without a file name do not clash on the unique index
  await call("POST", "/downloads", h, { title: "Empty one", source: "file" });
  await call("POST", "/downloads", h, { title: "Empty two", source: "file" });
  const link = (await call("POST", "/downloads", h, { title: "Play Store", source: "link", url: "https://play.google.com/x", platform: "android" })).json().download;
  const all = (await call("GET", "/downloads?limit=100", h)).json();
  assert.equal(all.total, 5);
  assert.deepEqual(all.stats, { total: 5, published: 0, drafts: 5, active: 5, bytes: 14 });
  assert.equal((await call("GET", "/downloads?platform=android", h)).json().items[0].id, link.id);
  assert.equal((await call("GET", "/downloads?search=.*", h)).json().total, 0);
  // Publish Center: the two empty ones are not complete and do not wait
  assert.equal((await call("GET", "/publish/pending", h)).json().items[0].title, "3 downloads");
  const c = await make("Third", "third.apk");
  assert.deepEqual((await call("POST", "/publish/discard", h, { scopes: ["downloads"] })).json(), { discarded: ["downloads"] });
  assert.equal(await Download.countDocuments(), 2, "only the two incomplete drafts are left");
  assert.equal((await readdir(dir)).length, 1, "files of discarded downloads are removed (only the media file is left)");
  const d = await make("Fourth", "fourth.zip");
  assert.deepEqual((await call("POST", "/publish", h, { scopes: ["downloads"] })).json(), { published: ["downloads"] });
  const live = (await call("GET", "/downloads?status=published", h)).json();
  assert.equal(live.total, 1);
  assert.ok(live.items[0].publishedAt);
  assert.equal((await upload("PUT", "/downloads/" + d.id + "/file", "again.zip", Buffer.from("zz"))).statusCode, 409, "a live download keeps its file");
  assert.equal((await call("PATCH", "/downloads/" + d.id, h, { active: false })).json().download.active, false);
  assert.equal((await mongoDownloadStore.listLive()).length, 0, "switched off");
  assert.equal(c.fileName, "third.apk");
  assert.equal((await call("DELETE", "/downloads/" + d.id, h)).statusCode, 204);
  assert.equal((await readdir(dir)).length, 1);
});

'@

# ---- 2. changes to files that already exist ----
$patches = @(
    @{ file = 'src\config.ts'; edits = @(
        @{ rx = @'
(export type Config = \{\n)
'@; rep = @'
$1  // Folder where uploaded files (Media Library, Downloads) are kept. Not in git.
  uploadDir: string;

'@; done = @'
uploadDir: string;
'@ }
        @{ rx = @'
(\n  return \{\n)
'@; rep = @'
$1    uploadDir: env.UPLOAD_DIR?.trim() || "uploads",

'@; done = @'
UPLOAD_DIR
'@ }
    ) }
    @{ file = 'src\app.ts'; edits = @(
        @{ old = @'
import { registerGuards } from "./http/guard.ts";
'@; new = @'
import { registerGuards } from "./http/guard.ts";
import { downloadsHook } from "./downloads/hook.ts";
import { downloadRoutes } from "./downloads/routes.ts";
import type { DownloadStore } from "./downloads/store.ts";
import type { FileStorage } from "./files/storage.ts";
import { mediaRoutes } from "./media/routes.ts";
import type { MediaStore } from "./media/store.ts";
import type { PublishHook } from "./site/hooks.ts";
'@ }
        @{ old = @'
site?: SiteStore; datasets?: DatasetStore };
'@; new = @'
site?: SiteStore; datasets?: DatasetStore; media?: MediaStore; downloads?: DownloadStore; files?: FileStorage };
'@ }
        @{ old = @'
    if (deps.site) await siteRoutes(app, deps.site, guards, deps.shops && deps.datasets ? { datasets: deps.datasets, shops: deps.shops } : undefined);
'@; new = @'
    // Modules that keep files need `files`. Modules with drafts join Publish Center through a hook.
    const hooks: PublishHook[] = [];
    if (deps.media && deps.files) await mediaRoutes(app, deps.media, deps.files, guards);
    if (deps.downloads && deps.files) {
      await downloadRoutes(app, deps.downloads, deps.files, guards);
      hooks.push(downloadsHook(deps.downloads, deps.files));
    }
    if (deps.site) await siteRoutes(app, deps.site, guards, deps.shops && deps.datasets ? { datasets: deps.datasets, shops: deps.shops } : undefined, hooks);
'@ }
    ) }
    @{ file = 'src\server.ts'; edits = @(
        @{ old = @'
import { closeDb, connectDb, pingDb } from "./db.ts";
'@; new = @'
import { closeDb, connectDb, pingDb } from "./db.ts";
import { ensureDownloadIndexes, mongoDownloadStore } from "./downloads/mongoStore.ts";
import { diskStorage } from "./files/diskStorage.ts";
import { ensureMediaIndexes, mongoMediaStore } from "./media/mongoStore.ts";
'@ }
        @{ old = @'
site: mongoSiteStore, datasets: mongoDatasetStore });
'@; new = @'
site: mongoSiteStore, datasets: mongoDatasetStore, media: mongoMediaStore, downloads: mongoDownloadStore, files: diskStorage(config.uploadDir) });
'@ }
        @{ old = @'
  await ensureDatasetIndexes();

'@; new = @'
  await ensureDatasetIndexes();
  await ensureMediaIndexes();
  await ensureDownloadIndexes();

'@ }
    ) }
    @{ file = 'src\site\routes.ts'; edits = @(
        @{ old = @'
import type { SiteDoc, SiteStore } from "./store.ts";
'@; new = @'
import { HOOK_IDS, type PublishHook } from "./hooks.ts";
import type { SiteDoc, SiteStore } from "./store.ts";
'@ }
        @{ old = @'
enum: [...KIND_IDS, DATA_ID] } } },
'@; new = @'
enum: [...KIND_IDS, DATA_ID, ...HOOK_IDS] } } },
'@ }
        @{ old = @'
guards: Guards, data?: DataDeps): Promise<void> {
'@; new = @'
guards: Guards, data?: DataDeps, hooks: PublishHook[] = []): Promise<void> {
'@ }
        @{ old = @'
    return items;
  }
'@; new = @'
    for (const h of hooks) {
      const p = await h.pending();
      if (p) items.push({ id: h.id, ...p });
    }
    return items;
  }
'@ }
        @{ old = @'
      for (const id of todo) {

'@; new = @'
      for (const id of todo) {
        const hook = hooks.find((h) => h.id === id);
        if (hook) {
          await hook.publish();
          published.push(id);
          continue;
        }

'@ }
        @{ old = @'
        if (wanted && !wanted.includes(p.id)) continue;

'@; new = @'
        if (wanted && !wanted.includes(p.id)) continue;
        const hook = hooks.find((h) => h.id === p.id);
        if (hook) {
          await hook.discard();
          discarded.push(p.id);
          continue;
        }

'@ }
    ) }
    @{ file = '.env.example'; edits = @(
        @{ old = @'
LOG_LEVEL=info
'@; new = @'
LOG_LEVEL=info
# Folder for uploaded files (Media Library, Downloads). Back it up with the database.
UPLOAD_DIR=uploads
'@ }
    ) }
)

# PROGRESS.md is only changed after the tests pass.
$progress = @(
    @{ file = 'PROGRESS.md'; edits = @(
        @{ old = @'
| 5 | Media Library and Downloads (file upload) | Todo | |
'@; new = @'
| 5 | Media Library API: upload (file is the request body), list (page, search, kind filter, sort, counts), preview / download file, rename, delete | Done | change39 |
| 5 | Downloads API: add file or link (draft), upload file, edit details, switch on / off, delete, waiting list and publish / discard in Publish Center | Done | change39 |
'@ }
        @{ old = @'
Publishing works now for Content, Theme and Data sets.
'@; new = @'
Publishing works now for Content, Theme, Data sets and Downloads.
'@ }
        @{ old = @'

Tests: npm run check
'@; new = @'
- Uploaded files are kept in the UPLOAD_DIR folder (default uploads/, not in git) and their details in MongoDB. Back up the folder together with the database. Media Library files up to 25 MB, Downloads up to 500 MB. Pages and programs (html, js, exe...) are refused in the Media Library.
- A live download keeps its file (a new file means a new download). Its title, description, version, link and on / off can still be changed and apply at once. Versions and rollback come with module 7.
- Files are not deleted when a shop or page still shows them, because nothing stores that link yet. The public read API (module 8) will serve published downloads.

Tests: npm run check
'@ }
    ) }
)

# ---- the text above may have Windows line endings if this file was saved with them: make everything plain \n ----
foreach ($k in @($files.Keys)) { $files[$k] = $files[$k].Replace("`r`n", "`n") }
foreach ($p in $patches + $progress) {
    foreach ($e in $p.edits) { foreach ($k in @($e.Keys)) { $e[$k] = $e[$k].Replace("`r`n", "`n") } }
}

# ---- check everything BEFORE writing anything (all problems are listed together) ----
$plan = @()
$bad = 0
foreach ($p in $patches) {
    $path = Join-Path $api $p.file
    if (-not (Test-Path -LiteralPath $path)) { Write-Host ('Not found: ' + $path) -ForegroundColor Red; $bad++; continue }
    $r = Read-Lf $path
    $text = $r.text
    $todo = 0
    foreach ($e in $p.edits) {
        if ($e.ContainsKey('rx')) {
            if ($text.Contains($e.done)) { continue }
            $n = [regex]::Matches($text, $e.rx).Count
            if ($n -ne 1) { Write-Host ('NOT AS EXPECTED: ' + $p.file + '  (pattern found ' + $n + ' times)  ' + $e.rx.Split("`n")[0]) -ForegroundColor Red; $bad++; continue }
            $text = [regex]::new($e.rx).Replace($text, $e.rep, 1)
            $todo++
            continue
        }
        if ($text.Contains($e.new)) { continue }
        $n = Count-Of $text $e.old
        if ($n -ne 1) { Write-Host ('NOT AS EXPECTED: ' + $p.file + '  (text found ' + $n + ' times)  ' + $e.old.Split("`n")[0]) -ForegroundColor Red; $bad++; continue }
        $text = $text.Replace($e.old, $e.new)
        $todo++
    }
    $plan += @{ path = $path; text = $text; crlf = $r.crlf; todo = $todo; file = $p.file }
}
if ($bad -gt 0) {
    Write-Host "`nNothing was changed. Send me the red lines above and the text of the files named there (for example: Get-Content .\src\config.ts)." -ForegroundColor Red
    exit 1
}

# ---- write ----
foreach ($rel in $files.Keys) {
    $path = Join-Path $api $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    Write-Text $path $files[$rel] $false
    Write-Host ('Wrote   ' + $rel) -ForegroundColor Green
}
foreach ($x in $plan) {
    if ($x.todo -gt 0) { Write-Text $x.path $x.text $x.crlf; Write-Host ('Updated ' + $x.file) -ForegroundColor Green }
    else { Write-Host ('Already ' + $x.file) }
}

# ---- test ----
$start = (Get-Location).Path
Set-Location -LiteralPath $api
try {
    Write-Host "`nRunning npm run check (typecheck + tests) ..." -ForegroundColor Cyan
    & npm run check
    if ($LASTEXITCODE -ne 0) { throw 'npm run check failed' }
} catch {
    Write-Host ($_.Exception.Message + '. PROGRESS.md was not changed. Send me the output above.') -ForegroundColor Red
    Set-Location -LiteralPath $start
    exit 1
}
Set-Location -LiteralPath $start

# ---- progress report (only after the tests passed) ----
foreach ($p in $progress) {
    $path = Join-Path $api $p.file
    $r = Read-Lf $path
    $text = $r.text
    foreach ($e in $p.edits) {
        if ($text.Contains($e.new)) { continue }
        if ((Count-Of $text $e.old) -eq 1) { $text = $text.Replace($e.old, $e.new) }
        else { Write-Host ('PROGRESS.md line not found, skipped: ' + $e.old.Split("`n")[0]) -ForegroundColor Yellow }
    }
    Write-Text $path $text $r.crlf
    Write-Host ('Updated ' + $p.file) -ForegroundColor Green
}

Write-Host "`nModule 5 done. Tests passed." -ForegroundColor Green
Write-Host 'Next: run  npm run test:db  inside saleproof-api to test with the real database (needs .env).' -ForegroundColor Cyan
Write-Host 'Uploaded files go to the uploads folder in saleproof-api (set UPLOAD_DIR in .env to change it).' -ForegroundColor Cyan