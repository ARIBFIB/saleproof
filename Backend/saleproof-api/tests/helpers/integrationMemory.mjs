// In-memory version of the integration store, same behaviour as mongoIntegrationStore.
export function memoryIntegrations() {
  const rows = new Map();
  return {
    rows,
    store: {
      list: async () => [...rows.values()].sort((a, b) => (a.serviceId < b.serviceId ? -1 : 1)),
      get: async (id) => rows.get(id) ?? null,
      upsert: async (rec) => {
        const next = { ...rec, updatedAt: new Date() };
        rows.set(rec.serviceId, next);
        return { ...next };
      },
      remove: async (id) => rows.delete(id),
    },
  };
}