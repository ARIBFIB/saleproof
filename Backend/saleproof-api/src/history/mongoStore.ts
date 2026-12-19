import mongoose from "mongoose";
import type { HistoryEntry, HistoryStore } from "./store.ts";

const schema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    live: { type: mongoose.Schema.Types.Mixed, default: null },
    by: { type: String, required: true },
    at: { type: Date, required: true },
  },
  { minimize: false },
);
schema.index({ key: 1, at: -1 });

export const HistoryModel = mongoose.model("PublishHistory", schema);

export async function ensureHistoryIndexes(): Promise<void> {
  await HistoryModel.init();
}

type Raw = { _id: unknown; key: string; live?: unknown; by: string; at: Date };
const toEntry = (d: Raw): HistoryEntry => ({ id: String(d._id), key: d.key, live: d.live ?? null, by: d.by, at: d.at });

export const mongoHistoryStore: HistoryStore = {
  async record(key, live, by) {
    const d = await HistoryModel.create({ key, live, by, at: new Date() });
    return toEntry(d.toObject() as Raw);
  },
  async list(key, limit) {
    const docs = await HistoryModel.find(key ? { key } : {}).sort({ at: -1, _id: -1 }).limit(limit).lean();
    return docs.map((d) => toEntry(d as Raw));
  },
  async find(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await HistoryModel.findById(id).lean();
    return d ? toEntry(d as Raw) : null;
  },
};
