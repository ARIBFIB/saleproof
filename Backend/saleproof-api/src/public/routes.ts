import type { FastifyInstance } from "fastify";
import type { DatasetStore } from "../data/store.ts";
import type { DownloadStore } from "../downloads/store.ts";
import type { FileStorage } from "../files/storage.ts";
import { withDefaults } from "../site/features.ts";
import type { SiteStore } from "../site/store.ts";
import type { ShopStore } from "../shops/store.ts";
import type { PublicCache } from "../http/cache.ts";

export type PublicDeps = { shops?: ShopStore; datasets?: DatasetStore; downloads?: DownloadStore; files?: FileStorage; site?: SiteStore; cache?: PublicCache };

const subParams = { type: "object", required: ["sub"], properties: { sub: { type: "string", pattern: "^[A-Za-z0-9-]{3,30}$" } } } as const;
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const CACHE = "public, max-age=30";

// What saleproof-client reads. No sign-in, read only. Only LIVE shops and PUBLISHED data are ever shown.
// A shop that is paused, pending or unknown looks the same (404), so nobody can list the shops that exist.
export async function publicApiRoutes(app: FastifyInstance, deps: PublicDeps): Promise<void> {
  const { shops, datasets, downloads, files, site, cache } = deps;
  // Short memory cache (see http/cache.ts). Without one, every call goes straight to the database, as before.
  const cached = <T>(key: string, load: () => Promise<T>, big = false): Promise<T> => (cache ? cache.get(key, load, big) : load());

  if (shops) {
    const liveShop = (sub: string) =>
      cached("shop:" + sub.toLowerCase(), async () => {
        const s = await shops.findShopBySub(sub.toLowerCase());
        return s && s.status === "live" ? s : null;
      });

    // The shop itself. `id` is what /public/site?shop=<id> wants.
    app.get<{ Params: { sub: string } }>("/public/shops/:sub", { schema: { params: subParams } }, async (req, reply) => {
      const s = await liveShop(req.params.sub);
      if (!s) return reply.status(404).send({ error: "Shop not found." });
      reply.header("cache-control", CACHE);
      return { shop: { id: s.id, name: s.name, city: s.city, sub: s.sub, icon: s.icon, hasData: s.datasetId !== null } };
    });

    // The published data set this shop shows (records included).
    if (datasets) {
      app.get<{ Params: { sub: string } }>("/public/shops/:sub/data", { schema: { params: subParams } }, async (req, reply) => {
        const s = await liveShop(req.params.sub);
        const dsId = s?.datasetId ?? null;
        const d = dsId ? await cached("dataset:" + dsId, () => datasets.findDataset(dsId), true) : null;
        if (!s || !d || !d.published) return reply.status(404).send({ error: "No data for this shop." });
        reply.header("cache-control", CACHE);
        return {
          dataset: {
            name: d.name,
            layout: d.layout,
            map: d.map,
            options: d.options,
            records: d.records,
            publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
            rows: d.rows,
          },
        };
      });
    }
  }

  if (downloads) {
    // The Downloads page can be switched off in Feature Toggles.
    const pageOn = async () => (site ? withDefaults((await cached("doc:features", () => site.getDoc("features"))).live).downloads : true);

    app.get("/public/downloads", async (_req, reply) => {
      reply.header("cache-control", CACHE);
      if (!(await pageOn())) return { items: [], count: 0 };
      const items = (await cached("downloads:live", () => downloads.listLive()))
        .filter((d) => d.source === "link" || (d.fileName !== "" && files))
        .map((d) => ({
          id: d.id,
          title: d.title,
          desc: d.desc,
          version: d.version,
          platform: d.platform,
          size: d.source === "file" ? d.size : 0,
          // A file is fetched from this API; a link goes straight to its own address.
          url: d.source === "link" ? d.url : "/public/downloads/" + d.id + "/file",
          publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
        }));
      return { items, count: items.length };
    });

    if (files) {
      // Always downloaded, never opened in the browser. Slower limit because files can be large.
      app.get<{ Params: { id: string } }>(
        "/public/downloads/:id/file",
        { schema: { params: idParams }, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
        async (req, reply) => {
          const d = (await pageOn()) ? await downloads.findDownload(req.params.id) : null;
          if (!d || !d.published || !d.active || d.source !== "file") return reply.status(404).send({ error: "File not found." });
          const f = await files.open(d.id);
          if (!f) return reply.status(404).send({ error: "File not found." });
          return reply
            .header("content-type", "application/octet-stream")
            .header("content-length", f.size)
            .header("content-disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(d.originalName || d.fileName))
            .header("x-content-type-options", "nosniff")
            .send(f.stream);
        },
      );
    }
  }
}
