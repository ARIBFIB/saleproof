import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { FEATURE_KEYS, knownOnly, withDefaults } from "./features.ts";
import type { SiteDoc, SiteStore } from "./store.ts";

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const ID = "^[A-Za-z0-9_-]{1,40}$";
const DAY = "^(\\d{4}-\\d{2}-\\d{2})?$";
const IMAGE = "^(|https?://\\S+|data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$";

const featuresBody = {
  type: "object",
  required: ["features"],
  additionalProperties: false,
  properties: {
    features: { type: "object", additionalProperties: false, properties: Object.fromEntries(FEATURE_KEYS.map((k) => [k, { type: "boolean" }])) },
  },
} as const;

const adSchema = {
  type: "object",
  required: ["id", "title", "text", "image", "link", "slot", "target", "start", "end", "active", "created"],
  additionalProperties: false,
  properties: {
    id: { type: "string", pattern: ID },
    title: { type: "string", minLength: 3, maxLength: 120 },
    text: { type: "string", maxLength: 300 },
    image: { type: "string", maxLength: 700_000, pattern: IMAGE },
    link: { type: "string", maxLength: 2000, pattern: "^https?://\\S+$" },
    slot: { type: "string", enum: ["top", "inline", "detail"] },
    // Shop ids. An empty list means every shop.
    target: { type: "array", maxItems: 200, uniqueItems: true, items: { type: "string", pattern: ID } },
    start: { type: "string", pattern: DAY },
    end: { type: "string", pattern: DAY },
    active: { type: "boolean" },
    created: { type: "string", maxLength: 40 },
  },
} as const;
const adsBody = {
  type: "object",
  required: ["ads"],
  additionalProperties: false,
  properties: { ads: { type: "array", maxItems: 200, items: adSchema } },
} as const;

type Ad = { id: string; start: string; end: string };

// "2026-02-30" passes the pattern but is not a day.
const realDay = (s: string) => s === "" || new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

export async function settingsRoutes(app: FastifyInstance, site: SiteStore, guards: Guards): Promise<void> {
  const who = (req: { user: { email: string } | null }) => req.user?.email ?? "unknown";

  // ---- Feature Toggles ----
  const featuresView = (d: SiteDoc) => {
    const draft = knownOnly(d.draft);
    return { draft, live: withDefaults(d.live), hasDraft: Object.keys(draft).length > 0, liveUpdatedAt: iso(d.liveUpdatedAt) };
  };

  app.get("/features", { preValidation: guards.signedIn }, async () => featuresView(await site.getDoc("features")));

  // Saves the switches as the draft. Only the ones that differ from live are kept, so setting everything back clears the draft.
  app.put<{ Body: { features: Record<string, boolean> } }>(
    "/features/draft",
    { preValidation: guards.editor, schema: { body: featuresBody } },
    async (req) => {
      const live = withDefaults((await site.getDoc("features")).live);
      const changed: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(req.body.features)) if (live[k] !== v) changed[k] = v;
      return featuresView(await site.setDraft("features", Object.keys(changed).length ? changed : null, who(req)));
    },
  );

  app.delete("/features/draft", { preValidation: guards.editor }, async (req) => featuresView(await site.setDraft("features", null, who(req))));

  // ---- Ads Manager ----
  const adsView = (d: SiteDoc) => ({
    draft: Array.isArray(d.draft) ? d.draft : null,
    live: Array.isArray(d.live) ? d.live : [],
    hasDraft: Array.isArray(d.draft),
    liveUpdatedAt: iso(d.liveUpdatedAt),
  });

  app.get("/ads", { preValidation: guards.signedIn }, async () => adsView(await site.getDoc("ads")));

  // Saves the whole list of ads as the draft. The same list as live clears the draft.
  app.put<{ Body: { ads: Ad[] } }>(
    "/ads/draft",
    { preValidation: guards.editor, schema: { body: adsBody } },
    async (req, reply) => {
      const ads = req.body.ads;
      if (new Set(ads.map((a) => a.id)).size !== ads.length) return reply.status(400).send({ error: "Two ads have the same id." });
      for (const a of ads) {
        if (!realDay(a.start) || !realDay(a.end)) return reply.status(400).send({ error: "A date is not a real day." });
        if (a.start && a.end && a.end < a.start) return reply.status(400).send({ error: "The end date must be on or after the start date." });
      }
      const live = adsView(await site.getDoc("ads")).live;
      const same = JSON.stringify(ads) === JSON.stringify(live);
      return adsView(await site.setDraft("ads", same ? null : ads, who(req)));
    },
  );

  app.delete("/ads/draft", { preValidation: guards.editor }, async (req) => adsView(await site.setDraft("ads", null, who(req))));
}