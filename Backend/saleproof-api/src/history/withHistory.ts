import type { SiteStore } from "../site/store.ts";
import type { HistoryStore } from "./store.ts";

// Same site store, but every successful publish is also written to the history.
export function withHistory(site: SiteStore, history: HistoryStore): SiteStore {
  return {
    getDoc: (key) => site.getDoc(key),
    setDraft: (key, draft, by) => site.setDraft(key, draft, by),
    async publish(key, rev, live, by) {
      const done = await site.publish(key, rev, live, by);
      if (done) await history.record(key, done.live, by);
      return done;
    },
  };
}
