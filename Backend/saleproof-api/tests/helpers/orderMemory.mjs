import { refOf } from "../../src/orders/store.ts";

// In-memory version of the order store, same behaviour as mongoOrderStore.
export function memoryOrders() {
  const orders = new Map();
  let n = 0;
  const match = (o, f) =>
    (!f.kind || o.kind === f.kind) &&
    (!f.status || o.status === f.status) &&
    (!f.shopId || o.shopId === f.shopId) &&
    (!f.search || [o.name, o.phone, o.email, o.ref].some((v) => v.toLowerCase().includes(f.search.toLowerCase())));
  const sorted = (list, sort) => {
    const desc = sort.startsWith("-");
    const key = sort.replace("-", "");
    return list.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1));
  };
  return {
    orders,
    store: {
      listOrders: async (q) => {
        const list = sorted(
          [...orders.values()].filter((o) => match(o, q)),
          q.sort,
        );
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      exportOrders: async (f, max) =>
        sorted(
          [...orders.values()].filter((o) => match(o, f)),
          "-createdAt",
        ).slice(0, max),
      stats: async (shopId) => {
        const list = [...orders.values()].filter((o) => !shopId || o.shopId === shopId);
        const c = (fn) => list.filter(fn).length;
        return {
          total: list.length,
          new: c((o) => o.status === "new"),
          seen: c((o) => o.status === "seen"),
          done: c((o) => o.status === "done"),
          orders: c((o) => o.kind === "order"),
          inquiries: c((o) => o.kind === "inquiry"),
        };
      },
      findOrder: async (id) => orders.get(id) ?? null,
      createOrder: async (i) => {
        const rec = { ...i, ref: refOf(i.id), status: "new", note: "", createdAt: new Date(Date.now() + ++n), updatedAt: new Date() };
        orders.set(i.id, rec);
        return rec;
      },
      updateOrder: async (id, p) => (orders.has(id) ? Object.assign(orders.get(id), p, { updatedAt: new Date() }) : null),
      deleteOrder: async (id) => orders.delete(id),
    },
  };
}
