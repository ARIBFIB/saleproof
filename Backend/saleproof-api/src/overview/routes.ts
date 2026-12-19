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
    const out: Record<string, unknown> = {};
    let waiting = 0;
    if (deps.shops) out.shops = await deps.shops.countByStatus();
    if (deps.datasets) {
      const s = await deps.datasets.stats();
      out.datasets = s;
      waiting += s.drafts;
    }
    if (deps.media) out.media = await deps.media.stats();
    if (deps.downloads) {
      const s = await deps.downloads.stats();
      out.downloads = s;
      waiting += s.drafts;
    }
    if (deps.site) {
      for (const id of KIND_IDS) if (KINDS[id].pending((await deps.site.getDoc(id)).draft)) waiting++;
    }
    out.waitingToPublish = waiting;
    return out;
  });
}
