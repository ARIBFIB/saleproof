import mongoose from "mongoose";
import type { IntegrationRecord, IntegrationStore } from "./store.ts";

const schema = new mongoose.Schema(
  {
    serviceId: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    values: { type: mongoose.Schema.Types.Mixed, default: {} },
    secretKeys: { type: [String], default: [] },
    updatedBy: { type: String, default: "" },
  },
  { timestamps: true, minimize: false },
);

export const IntegrationModel = mongoose.model("Integration", schema);

export async function ensureIntegrationIndexes(): Promise<void> {
  await IntegrationModel.init();
}

type Raw = { serviceId: string; enabled?: boolean; values?: Record<string, string>; secretKeys?: string[]; updatedBy?: string; updatedAt?: Date };
const toRec = (d: Raw): IntegrationRecord => ({
  serviceId: d.serviceId,
  enabled: d.enabled ?? false,
  values: d.values ?? {},
  secretKeys: d.secretKeys ?? [],
  updatedAt: d.updatedAt ?? new Date(),
  updatedBy: d.updatedBy ?? "",
});

export const mongoIntegrationStore: IntegrationStore = {
  async list() {
    return (await IntegrationModel.find().sort({ serviceId: 1 }).lean()).map(toRec);
  },
  async get(serviceId) {
    const d = await IntegrationModel.findOne({ serviceId }).lean();
    return d ? toRec(d) : null;
  },
  async upsert(rec) {
    const d = await IntegrationModel.findOneAndUpdate(
      { serviceId: rec.serviceId },
      { $set: { enabled: rec.enabled, values: rec.values, secretKeys: rec.secretKeys, updatedBy: rec.updatedBy } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    return toRec(d);
  },
  async remove(serviceId) {
    return (await IntegrationModel.deleteOne({ serviceId })).deletedCount > 0;
  },
};