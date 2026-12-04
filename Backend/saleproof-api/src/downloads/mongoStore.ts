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
