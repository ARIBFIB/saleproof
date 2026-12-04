import mongoose from "mongoose";
import { DuplicateSubError, type ShopRecord, type ShopStatus, type ShopStore } from "./store.ts";

const shopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    city: { type: String, trim: true, maxlength: 60, default: "" },
    sub: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ["live", "pending", "paused"], default: "pending" },
    icon: { type: String, default: null },
    datasetId: { type: String, default: null },
  },
  { timestamps: true },
);
shopSchema.index({ status: 1, createdAt: -1 });

export const Shop = mongoose.model("Shop", shopSchema);

export async function ensureShopIndexes(): Promise<void> {
  await Shop.init();
}

const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isDuplicate = (err: unknown) => typeof err === "object" && err !== null && (err as { code?: number }).code === 11000;

type Doc = {
  _id: unknown;
  name: string;
  city?: string | null;
  sub: string;
  status?: string | null;
  icon?: string | null;
  datasetId?: string | null;
  createdAt?: Date | null;
};

function toShop(d: Doc | null): ShopRecord | null {
  if (!d) return null;
  return {
    id: String(d._id),
    name: d.name,
    city: d.city ?? "",
    sub: d.sub,
    status: (d.status ?? "pending") as ShopStatus,
    icon: d.icon ?? null,
    datasetId: d.datasetId ?? null,
    createdAt: d.createdAt ?? null,
  };
}

export const mongoShopStore: ShopStore = {
  async listShops(q) {
    const filter: Record<string, unknown> = {};
    if (q.status) filter.status = q.status;
    if (q.search) {
      const rx = trusted({ $regex: escapeRegex(q.search), $options: "i" });
      filter.$or = [{ name: rx }, { sub: rx }, { city: rx }];
    }
    const [docs, total] = await Promise.all([
      Shop.find(filter)
        .sort(q.sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      Shop.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toShop(d) as ShopRecord), total };
  },
  async countByStatus() {
    const rows = await Shop.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]);
    const out: Record<ShopStatus, number> = { live: 0, pending: 0, paused: 0 };
    for (const r of rows) if (r._id in out) out[r._id as ShopStatus] = r.n;
    return out;
  },
  async findShop(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    return toShop(await Shop.findById(id).lean());
  },
  async findShopBySub(sub) {
    return toShop(await Shop.findOne({ sub }).lean());
  },
  async createShop(input) {
    try {
      return toShop((await Shop.create({ ...input, status: "pending" })).toObject()) as ShopRecord;
    } catch (err) {
      if (isDuplicate(err)) throw new DuplicateSubError();
      throw err;
    }
  },
  async updateShop(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    try {
      return toShop(await Shop.findByIdAndUpdate(id, patch, { returnDocument: "after", runValidators: true }).lean());
    } catch (err) {
      if (isDuplicate(err)) throw new DuplicateSubError();
      throw err;
    }
  },
  async deleteShop(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await Shop.findByIdAndDelete(id).lean()) !== null;
  },
  async countByDatasets(ids) {
    const out: Record<string, number> = {};
    if (ids.length === 0) return out;
    // aggregate (not find) so the list of ids is used as it is.
    const rows = await Shop.aggregate<{ _id: string; n: number }>([{ $match: { datasetId: { $in: ids } } }, { $group: { _id: "$datasetId", n: { $sum: 1 } } }]);
    for (const r of rows) out[r._id] = r.n;
    return out;
  },
};
