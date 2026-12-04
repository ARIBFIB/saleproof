import { DuplicateFileNameError } from "../../src/downloads/store.ts";

// In-memory versions of file storage, media store and downloads store, same behaviour as the real ones.
export function memoryFiles() {
  const blobs = new Map();
  return {
    blobs,
    store: {
      save: async (id, source, max) => {
        const chunks = [];
        let size = 0;
        for await (const c of source) {
          size += c.length;
          if (size > max) return null;
          chunks.push(c);
        }
        if (size === 0) return 0;
        blobs.set(id, Buffer.concat(chunks));
        return size;
      },
      open: async (id) => {
        const b = blobs.get(id);
        if (!b) return null;
        const { Readable } = await import("node:stream");
        return { stream: Readable.from([b]), size: b.length };
      },
      remove: async (id) => void blobs.delete(id),
    },
  };
}

const sorter = (q) => {
  const desc = q.sort.startsWith("-");
  const key = q.sort.replace("-", "");
  return (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * (desc ? -1 : 1);
};

export function memoryMedia() {
  const items = new Map();
  let n = 0;
  return {
    items,
    store: {
      listMedia: async (q) => {
        let list = [...items.values()];
        if (q.kind) list = list.filter((m) => m.kind === q.kind);
        if (q.search) list = list.filter((m) => m.name.toLowerCase().includes(q.search.toLowerCase()));
        list.sort(sorter(q));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      stats: async () => {
        const all = [...items.values()];
        return {
          total: all.length,
          images: all.filter((m) => m.kind === "image").length,
          docs: all.filter((m) => m.kind === "doc").length,
          other: all.filter((m) => m.kind === "other").length,
          bytes: all.reduce((s, m) => s + m.size, 0),
        };
      },
      findMedia: async (id) => items.get(id) ?? null,
      createMedia: async (i) => {
        const rec = { id: i.id, name: i.name, type: i.type, kind: i.kind, size: i.size, createdAt: new Date(Date.now() + ++n), createdBy: i.by };
        items.set(i.id, rec);
        return { ...rec };
      },
      renameMedia: async (id, name) => (items.has(id) ? Object.assign(items.get(id), { name }) : null),
      deleteMedia: async (id) => items.delete(id),
    },
  };
}

export function memoryDownloads() {
  const items = new Map();
  let n = 0;
  const complete = (d) => !d.published && (d.source === "link" || d.fileName !== "");
  return {
    items,
    store: {
      listDownloads: async (q) => {
        let list = [...items.values()];
        if (q.platform) list = list.filter((d) => d.platform === q.platform);
        if (q.status) list = list.filter((d) => d.published === (q.status === "published"));
        if (q.search) list = list.filter((d) => d.title.toLowerCase().includes(q.search.toLowerCase()));
        list.sort(sorter(q));
        return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
      },
      stats: async () => {
        const all = [...items.values()];
        const published = all.filter((d) => d.published).length;
        return { total: all.length, published, drafts: all.length - published, active: all.filter((d) => d.active).length, bytes: all.reduce((s, d) => s + d.size, 0) };
      },
      findDownload: async (id) => (items.has(id) ? { ...items.get(id) } : null),
      createDownload: async (i) => {
        const rec = {
          id: i.id, title: i.title, desc: i.desc, version: i.version, platform: i.platform, source: i.source,
          fileName: "", originalName: "", type: "", size: 0, url: i.url, published: false, active: true,
          createdAt: new Date(Date.now() + ++n), publishedAt: null,
        };
        items.set(i.id, rec);
        return { ...rec };
      },
      updateDownload: async (id, p) => (items.has(id) ? { ...Object.assign(items.get(id), p) } : null),
      setFile: async (id, f) => {
        const d = items.get(id);
        if (!d || d.source !== "file" || d.published) return null;
        if ([...items.values()].some((x) => x.id !== id && x.fileName === f.fileName)) throw new DuplicateFileNameError();
        return { ...Object.assign(d, f) };
      },
      usedFileNames: async () => [...items.values()].filter((d) => d.fileName).map((d) => d.fileName),
      deleteDownload: async (id) => items.delete(id),
      listDrafts: async () => [...items.values()].filter(complete).map((d) => ({ id: d.id, title: d.title, hasFile: d.source === "file" })),
      publishDrafts: async (ids) => {
        let c = 0;
        for (const id of ids) if (items.has(id) && complete(items.get(id))) { Object.assign(items.get(id), { published: true, publishedAt: new Date() }); c++; }
        return c;
      },
      deleteDrafts: async (ids) => {
        const gone = ids.filter((id) => items.has(id) && complete(items.get(id)));
        for (const id of gone) items.delete(id);
        return gone;
      },
      listLive: async () => [...items.values()].filter((d) => d.published && d.active),
    },
  };
}
