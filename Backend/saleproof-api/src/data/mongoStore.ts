import mongoose from "mongoose";
import type { DatasetOptions, Row } from "./layouts.ts";
import type { DatasetFull, DatasetRecord, DatasetStats, DatasetStore } from "./store.ts";

const datasetSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    layout: { type: String, required: true },
    map: { type: mongoose.Schema.Types.Mixed, default: {} },
    options: { type: mongoose.Schema.Types.Mixed, default: null },
    fields: { type: Number, default: 0 },
    rowCount: { type: Number, default: 0 },
    // Records are kept as one JSON text. Column names from CSV or Excel files may contain dots or start
    // with "$", which MongoDB field names do not like. The list never loads this (select: false).
    rowsJson: { type: String, required: true, select: false },
    published: { type: Boolean, default: false },
    publishedAt: { type: Date, default: null },
    createdBy: { type: String, default: null },
  },
  { timestamps: true, minimize: false },
);
datasetSchema.index({ published: 1, createdAt: -1 });
datasetSchema.index({ layout: 1 });

export const Dataset = mongoose.model("Dataset", datasetSchema);

export async function ensureDatasetIndexes(): Promise<void> {
  await Dataset.init();
}

const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Doc = {
  _id: unknown;
  name: string;
  layout: string;
  map?: Record<string, string> | null;
  options?: DatasetOptions | null;
  fields?: number | null;
  rowCount?: number | null;
  rowsJson?: string;
  published?: boolean | null;
  createdAt?: Date | null;
  publishedAt?: Date | null;
};

function toRecord(d: Doc): DatasetRecord {
  return {
    id: String(d._id),
    name: d.name,
    layout: d.layout,
    map: d.map ?? {},
    options: d.options ?? null,
    fields: d.fields ?? 0,
    records: d.rowCount ?? 0,
    published: d.published ?? false,
    createdAt: d.createdAt ?? null,
    publishedAt: d.publishedAt ?? null,
  };
}

const idList = (ids: string[]) => ids.filter((i) => mongoose.isValidObjectId(i));

export const mongoDatasetStore: DatasetStore = {
  async listDatasets(q) {
    const filter: Record<string, unknown> = {};
    if (q.layout) filter.layout = q.layout;
    if (q.status) filter.published = q.status === "published";
    if (q.search) filter.name = trusted({ $regex: escapeRegex(q.search), $options: "i" });
    const sort = q.sort.replace("records", "rowCount");
    const [docs, total] = await Promise.all([
      Dataset.find(filter)
        .sort(sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      Dataset.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toRecord(d as Doc)), total };
  },
  async stats(): Promise<DatasetStats> {
    const rows = await Dataset.aggregate<{ total: number; published: number; records: number; layouts: string[] }>([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          published: { $sum: { $cond: ["$published", 1, 0] } },
          records: { $sum: "$rowCount" },
          layouts: { $addToSet: "$layout" },
        },
      },
    ]);
    const r = rows[0];
    if (!r) return { total: 0, published: 0, drafts: 0, records: 0, formats: 0 };
    return { total: r.total, published: r.published, drafts: r.total - r.published, records: r.records, formats: r.layouts.length };
  },
  async findDataset(id): Promise<DatasetFull | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Dataset.findById(id).select("+rowsJson").lean();
    if (!d) return null;
    return { ...toRecord(d as Doc), rows: JSON.parse((d as Doc).rowsJson ?? "[]") as Row[] };
  },
  async datasetExists(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await Dataset.exists({ _id: id })) !== null;
  },
  async createDataset(input) {
    const doc = await Dataset.create({
      name: input.name,
      layout: input.layout,
      map: input.map,
      options: input.options,
      fields: input.fields,
      rowCount: input.rows.length,
      rowsJson: JSON.stringify(input.rows),
      published: false,
      createdBy: input.by,
    });
    return toRecord(doc.toObject() as Doc);
  },
  async updateDraft(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Dataset.findOneAndUpdate({ _id: id, published: false }, patch, { returnDocument: "after", runValidators: true }).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async deleteDataset(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await Dataset.findByIdAndDelete(id).lean()) !== null;
  },
  async listDrafts() {
    const docs = await Dataset.find({ published: false }).sort("createdAt _id").lean();
    return docs.map((d) => ({ id: String(d._id), name: d.name }));
  },
  async publishDrafts(ids) {
    const list = idList(ids);
    if (list.length === 0) return 0;
    const res = await Dataset.updateMany({ published: false, _id: trusted({ $in: list }) }, { $set: { published: true, publishedAt: new Date() } });
    return res.modifiedCount;
  },
  async deleteDrafts(ids) {
    const list = idList(ids);
    if (list.length === 0) return 0;
    const res = await Dataset.deleteMany({ published: false, _id: trusted({ $in: list }) });
    return res.deletedCount;
  },
};
