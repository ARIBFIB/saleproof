import type { FastifyInstance } from "fastify";
import { contentToMap } from "./kinds.ts";
import { withDefaults } from "./features.ts";
import type { SiteStore } from "./store.ts";
import type { PublicCache } from "../http/cache.ts";

type LiveAd = { id: string; title: string; text: string; image: string; link: string; slot: string; target: string[]; start: string; end: string; active: boolean };

// Which live ads a visitor may see today. `shop` is the shop the visitor is on (ads with no target show everywhere).
export function adsFor(list: unknown, shop: string | undefined, today: string) {
  const ads = Array.isArray(list) ? (list as LiveAd[]) : [];
  return ads
    .filter((a) => a.active && (!a.start || a.start <= today) && (!a.end || a.end >= today))
    .filter((a) => a.target.length === 0 || (shop !== undefined && a.target.includes(shop)))
    .map((a) => ({ id: a.id, title: a.title, text: a.text, image: a.image, link: a.link, slot: a.slot }));
}

// What saleproof-client reads. No sign-in. Only LIVE (published) values are ever shown here, never drafts.
export async function publicRoutes(app: FastifyInstance, site: SiteStore, cache?: PublicCache): Promise<void> {
  app.get<{ Querystring: { shop?: string } }>(
    "/public/site",
    { schema: { querystring: { type: "object", additionalProperties: false, properties: { shop: { type: "string", pattern: "^[A-Za-z0-9_-]{1,40}$" } } } } },
    async (req, reply) => {
      const [content, theme, features, ads] = await Promise.all(["content", "theme", "features", "ads"].map((k) => (cache ? cache.get("doc:" + k, () => site.getDoc(k)) : site.getDoc(k))));
      const features_ = withDefaults(features.live);
      const today = new Date().toISOString().slice(0, 10);
      reply.header("cache-control", "public, max-age=30");
      return {
        content: contentToMap(content.live),
        theme: theme.live ?? null,
        features: features_,
        // The ad slots can also be switched off in Feature Toggles.
        ads: adsFor(ads.live, req.query.shop, today).filter((a) => features_[a.slot === "top" ? "ad-top" : a.slot === "inline" ? "ad-list" : "ad-detail"]),
        updatedAt: [content, theme, features, ads].map((d) => d.liveUpdatedAt).filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0]?.toISOString() ?? null,
      };
    },
  );
}