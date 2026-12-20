import type { FastifyInstance } from "fastify";
import type { DatasetStore } from "../data/store.ts";
import type { DownloadStore } from "../downloads/store.ts";
import type { Guards } from "../http/guard.ts";
import type { MediaStore } from "../media/store.ts";
import type { ShopStore } from "../shops/store.ts";
import { KIND_IDS, KINDS } from "../site/kinds.ts";
import type { SiteStore } from "../site/store.ts";

export type OverviewDeps = { shops?: ShopStore; datasets?: DatasetStore; media?: MediaStore; downloads?: DownloadStore; site?: SiteStore };

// Numbers for the admin Overview screen. A part is left out when its module is not connected.
export async function overviewRoutes(app: FastifyInstance, deps: OverviewDeps, guards: Guards): Promise<void> {
  app.get("/overview", { preValidation: guards.signedIn }, async () => {
    const site = deps.site;
    // Everything is asked at the same time, so the screen waits for the slowest answer, not for the sum of them.
    const [shops, datasets, media, downloads, docs] = await Promise.all([
      deps.shops ? deps.shops.countByStatus() : undefined,
      deps.datasets ? deps.datasets.stats() : undefined,
      deps.media ? deps.media.stats() : undefined,
      deps.downloads ? deps.downloads.stats() : undefined,
      site ? Promise.all(KIND_IDS.map((id) => site.getDoc(id))) : undefined,
    ]);
    const out: Record<string, unknown> = {};
    let waiting = 0;
    if (shops) out.shops = shops;
    if (datasets) {
      out.datasets = datasets;
      waiting += datasets.drafts;
    }
    if (media) out.media = media;
    if (downloads) {
      out.downloads = downloads;
      waiting += downloads.drafts;
    }
    if (docs) KIND_IDS.forEach((id, i) => { if (KINDS[id].pending(docs[i]?.draft)) waiting++; });
    out.waitingToPublish = waiting;
    return out;
  });
}
