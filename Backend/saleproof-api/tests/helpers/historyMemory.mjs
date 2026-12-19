// In-memory version of the history store.
export function memoryHistory() {
  const list = [];
  let n = 0;
  return {
    list,
    store: {
      record: async (key, live, by) => {
        const e = { id: (++n).toString(16).padStart(24, "0"), key, live, by, at: new Date(Date.now() + n) };
        list.push(e);
        return e;
      },
      list: async (key, limit) => list.filter((e) => !key || e.key === key).sort((a, b) => b.at - a.at).slice(0, limit),
      find: async (id) => list.find((e) => e.id === id) ?? null,
    },
  };
}
