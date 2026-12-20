// In-memory version of the dataset store, same behaviour as mongoDatasetStore.
export function memoryDatasets() {
  const sets = new Map();
  let n = 0;
  const rec = (d) => {
    const { rows: _rows, ...r } = d;
    return { ...r };
  };
  return {
    sets,
    store: {
      listDatasets: async (q) => {
        let list = [...sets.values()];
        if (q.layout) list = list.filter((d) => d.layout === q.layout);
        if (q.status) list = list.filter((d) => d.published === (q.status === "published"));
        if (q.search) list = list.filter((d) => d.name.toLowerCase().includes(q.search.toLowerCase()));
        const desc = q.sort.startsWith("-");
        const key = q.sort.replace("-", "");
        list.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit).map(rec), total: list.length };
      },
      stats: async () => {
        const all = [...sets.values()];
        const published = all.filter((d) => d.published).length;
        return {
          total: all.length,
          published,
          drafts: all.length - published,
          records: all.reduce((s, d) => s + d.records, 0),
          formats: new Set(all.map((d) => d.layout)).size,
        };
      },
      findDataset: async (id) => (sets.has(id) ? { ...sets.get(id), rows: JSON.parse(JSON.stringify(sets.get(id).rows)) } : null),
      datasetExists: async (id) => sets.has(id),
      createDataset: async (i) => {
        const id = (++n).toString(16).padStart(24, "e");
        const d = {
          id,
          name: i.name,
          layout: i.layout,
          map: i.map,
          options: i.options ?? null,
          fields: i.fields,
          records: i.rows.length,
          rows: i.rows,
          published: false,
          createdAt: new Date(Date.now() + n),
          publishedAt: null,
        };
        sets.set(id, d);
        return rec(d);
      },
      updateDraft: async (id, p) => {
        const d = sets.get(id);
        if (!d || d.published) return null;
        Object.assign(d, p);
        return rec(d);
      },
      deleteDataset: async (id) => sets.delete(id),
      listDrafts: async () => [...sets.values()].filter((d) => !d.published).map((d) => ({ id: d.id, name: d.name })),
      publishDrafts: async (ids) => {
        let c = 0;
        for (const id of ids) {
          const d = sets.get(id);
          if (d && !d.published) {
            d.published = true;
            d.publishedAt = new Date();
            c++;
          }
        }
        return c;
      },
      deleteDrafts: async (ids) => {
        let c = 0;
        for (const id of ids) if (sets.get(id) && !sets.get(id).published && sets.delete(id)) c++;
        return c;
      },
    },
  };
}
