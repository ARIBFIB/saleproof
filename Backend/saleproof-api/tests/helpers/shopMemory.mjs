import { DuplicateSubError } from "../../src/shops/store.ts";

// In-memory version of the shop store, same behaviour as mongoShopStore.
export function memoryShops(seed = []) {
  const shops = new Map();
  let n = 0;
  const add = (s) => {
    const id = s.id ?? (++n).toString(16).padStart(24, "d");
    const rec = { city: "", status: "pending", icon: null, datasetId: null, createdAt: new Date(Date.now() + n), ...s, id };
    shops.set(id, rec);
    return rec;
  };
  for (const s of seed) add(s);
  const bySub = (sub) => [...shops.values()].find((s) => s.sub === sub) ?? null;
  return {
    shops,
    store: {
      listShops: async (q) => {
        let list = [...shops.values()];
        if (q.status) list = list.filter((s) => s.status === q.status);
        if (q.search) list = list.filter((s) => (s.name + " " + s.sub + " " + s.city).toLowerCase().includes(q.search.toLowerCase()));
        const desc = q.sort.startsWith("-");
        const key = q.sort.replace("-", "");
        list.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      countByStatus: async () => {
        const out = { live: 0, pending: 0, paused: 0 };
        for (const s of shops.values()) out[s.status]++;
        return out;
      },
      findShop: async (id) => shops.get(id) ?? null,
      findShopBySub: async (sub) => bySub(sub),
      createShop: async (i) => {
        if (bySub(i.sub)) throw new DuplicateSubError();
        return add({ ...i, status: "pending" });
      },
      updateShop: async (id, p) => {
        if (!shops.has(id)) return null;
        if (p.sub && bySub(p.sub) && bySub(p.sub).id !== id) throw new DuplicateSubError();
        return Object.assign(shops.get(id), p);
      },
      deleteShop: async (id) => shops.delete(id),
      countByDatasets: async (ids) => {
        const out = {};
        for (const s of shops.values()) if (s.datasetId && ids.includes(s.datasetId)) out[s.datasetId] = (out[s.datasetId] ?? 0) + 1;
        return out;
      },
    },
  };
}
