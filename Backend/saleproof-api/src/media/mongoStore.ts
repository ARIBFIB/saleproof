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
