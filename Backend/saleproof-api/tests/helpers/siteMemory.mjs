// In-memory version of the site store, same behaviour as mongoSiteStore.
export function memorySite() {
  const docs = new Map();
  const get = (key) => docs.get(key) ?? { key, draft: null, live: null, rev: 0, draftUpdatedAt: null, liveUpdatedAt: null, liveBy: null };
  return {
    docs,
    store: {
      getDoc: async (key) => ({ ...get(key) }),
      setDraft: async (key, draft) => {
        const d = get(key);
        const next = { ...d, draft, draftUpdatedAt: draft === null ? null : new Date(), rev: d.rev + 1 };
        docs.set(key, next);
        return { ...next };
      },
      publish: async (key, rev, live, by) => {
        const d = docs.get(key);
        if (!d || d.rev !== rev) return null;
        const next = { ...d, live, draft: null, draftUpdatedAt: null, liveUpdatedAt: new Date(), liveBy: by, rev: d.rev + 1 };
        docs.set(key, next);
        return { ...next };
      },
    },
  };
}
