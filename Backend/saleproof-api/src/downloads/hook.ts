import type { FileStorage } from "../files/storage.ts";
import type { PublishHook } from "../site/hooks.ts";
import type { DownloadStore } from "./store.ts";

export function downloadsHook(downloads: DownloadStore, files: FileStorage): PublishHook {
  return {
    id: "downloads",
    async pending() {
      const n = (await downloads.listDrafts()).length;
      if (n === 0) return null;
      return { title: n + (n === 1 ? " download" : " downloads"), meta: "Downloads Manager - waiting to go live" };
    },
    async publish() {
      await downloads.publishDrafts((await downloads.listDrafts()).map((d) => d.id));
    },
    async discard() {
      const gone = await downloads.deleteDrafts((await downloads.listDrafts()).map((d) => d.id));
      for (const id of gone) await files.remove(id);
    },
  };
}
