import mongoose from "mongoose";
import { refOf, type OrderFilter, type OrderRecord, type OrderStats, type OrderStatus, type OrderStore } from "./store.ts";

const orderSchema = new mongoose.Schema(
  {
    ref: { type: String, required: true, index: true },
    shopId: { type: String, required: true },
    shopName: { type: String, default: "" },
    shopSub: { type: String, default: "" },
    kind: { type: String, enum: ["order", "inquiry"], required: true },
    status: { type: String, enum: ["new", "seen", "done"], default: "new" },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    email: { type: String, trim: true, maxlength: 120, default: "" },
    message: { type: String, trim: true, maxlength: 1000, default: "" },
    items: [{ _id: false, title: { type: String, maxlength: 120 }, qty: { type: Number }, price: { type: Number } }],
    total: { type: Number, default: 0 },
    note: { type: String, trim: true, maxlength: 1000, default: "" },
  },
  { timestamps: true },
);
orderSchema.index({ shopId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export const Order = mongoose.model("Order", orderSchema);

export async function ensureOrderIndexes(): Promise<void> {
  await Order.init();
}

const trusted = mongoose.trusted;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Doc = {
  _id: unknown;
  ref?: string | null;
  shopId: string;
  shopName?: string | null;
  shopSub?: string | null;
  kind: string;
  status?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
  message?: string | null;
  items?: { title?: string | null; qty?: number | null; price?: number | null }[] | null;
  total?: number | null;
  note?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

function toRecord(d: Doc): OrderRecord {
  const id = String(d._id);
  return {
    id,
    ref: d.ref ?? refOf(id),
    shopId: d.shopId,
    shopName: d.shopName ?? "",
    shopSub: d.shopSub ?? "",
    kind: d.kind === "inquiry" ? "inquiry" : "order",
    status: (d.status as OrderStatus) ?? "new",
    name: d.name,
    phone: d.phone ?? "",
    email: d.email ?? "",
    message: d.message ?? "",
    items: (d.items ?? []).map((i) => ({ title: i.title ?? "", qty: i.qty ?? 1, price: i.price ?? 0 })),
    total: d.total ?? 0,
    note: d.note ?? "",
    createdAt: d.createdAt ?? null,
    updatedAt: d.updatedAt ?? null,
  };
}

function filterOf(f: OrderFilter): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (f.kind) filter.kind = f.kind;
  if (f.status) filter.status = f.status;
  if (f.shopId) filter.shopId = f.shopId;
  if (f.search) {
    const rx = trusted({ $regex: escapeRegex(f.search), $options: "i" });
    filter.$or = [{ name: rx }, { phone: rx }, { email: rx }, { ref: rx }];
  }
  return filter;
}

export const mongoOrderStore: OrderStore = {
  async listOrders(q) {
    const filter = filterOf(q);
    const [docs, total] = await Promise.all([
      Order.find(filter)
        .sort(q.sort + " _id")
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      Order.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toRecord(d as Doc)), total };
  },
  async exportOrders(f, max) {
    const docs = await Order.find(filterOf(f)).sort("-createdAt _id").limit(max).lean();
    return docs.map((d) => toRecord(d as Doc));
  },
  async stats(shopId): Promise<OrderStats> {
    const match = shopId ? [{ $match: { shopId } }] : [];
    const rows = await Order.aggregate<{ total: number; new: number; seen: number; done: number; orders: number; inquiries: number }>([
      ...match,
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          new: { $sum: { $cond: [{ $eq: ["$status", "new"] }, 1, 0] } },
          seen: { $sum: { $cond: [{ $eq: ["$status", "seen"] }, 1, 0] } },
          done: { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
          orders: { $sum: { $cond: [{ $eq: ["$kind", "order"] }, 1, 0] } },
          inquiries: { $sum: { $cond: [{ $eq: ["$kind", "inquiry"] }, 1, 0] } },
        },
      },
    ]);
    const r = rows[0];
    return r
      ? { total: r.total, new: r.new, seen: r.seen, done: r.done, orders: r.orders, inquiries: r.inquiries }
      : { total: 0, new: 0, seen: 0, done: 0, orders: 0, inquiries: 0 };
  },
  async findOrder(id) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Order.findById(id).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async createOrder(input) {
    const { id, ...rest } = input;
    const doc = await Order.create({ _id: id, ref: refOf(id), status: "new", ...rest });
    return toRecord(doc.toObject() as Doc);
  },
  async updateOrder(id, patch) {
    if (!mongoose.isValidObjectId(id)) return null;
    const d = await Order.findByIdAndUpdate(id, patch, { returnDocument: "after", runValidators: true }).lean();
    return d ? toRecord(d as Doc) : null;
  },
  async deleteOrder(id) {
    if (!mongoose.isValidObjectId(id)) return false;
    return (await Order.findByIdAndDelete(id).lean()) !== null;
  },
};
