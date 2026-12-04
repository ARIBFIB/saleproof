import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { KIND_IDS, KINDS, contentToMap, mapToContent, type Pair } from "./kinds.ts";
import type { DatasetStore } from "../data/store.ts";
import type { ShopStore } from "../shops/store.ts";
import { HOOK_IDS, type PublishHook } from "./hooks.ts";
import type { SiteDoc, SiteStore } from "./store.ts";

// Data sets (Data Manager) wait in Publish Center like the other kinds, but live in their own collection.
const DATA_ID = "datasets";
export type DataDeps = { datasets: DatasetStore; shops: ShopStore };

const KEY_PATTERN = "^[a-z0-9][a-z0-9_.-]{0,78}[a-z0-9]$";
const pair = {
  type: "object",
  required: ["en", "ur"],
  additionalProperties: false,
  properties: { en: { type: "string", maxLength: 2000 }, ur: { type: "string", maxLength: 2000 } },
} as const;
// Logo is a data URL made by the admin screen (under 512 KB). Real file upload comes with the Media Library.
const LOGO_PATTERN = "^data:image/(png|jpeg|webp|gif|svg\\+xml);base64,[A-Za-z0-9+/=]+$";
const themeSchema = {
  type: "object",
  required: ["primary", "radius", "font", "mode", "logo"],
  additionalProperties: false,
  properties: {
    primary: { type: "string", pattern: "^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$" },
    radius: { type: "integer", minimum: 0, maximum: 50 },
    font: { type: "string", enum: ["sans", "serif", "mono"] },
    mode: { type: "string", enum: ["light", "dark", "system"] },
    // null first: with type coercion on, null would otherwise turn into an empty string.
    logo: { anyOf: [{ type: "null" }, { type: "string", maxLength: 700_000, pattern: LOGO_PATTERN }] },
  },
} as const;
const scopesBody = {
  type: "object",
  additionalProperties: false,
  properties: { scopes: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", enum: [...KIND_IDS, DATA_ID, ...HOOK_IDS] } } },
} as const;

// The screen may call these with no body at all. Validation then sees an empty object.
const fillBody = async (req: { body?: unknown }) => {
  req.body ??= {};
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function siteRoutes(app: FastifyInstance, site: SiteStore, guards: Guards, data?: DataDeps, hooks: PublishHook[] = []): Promise<void> {
  const who = (req: { user: { email: string } | null }) => req.user?.email ?? "unknown";

  // ---- Content Manager: texts in English and Urdu ----
  const contentView = (d: SiteDoc) => ({
    draft: contentToMap(d.draft),
    live: contentToMap(d.live),
    hasDraft: KINDS.content.pending(d.draft) !== null,
    liveUpdatedAt: iso(d.liveUpdatedAt),
  });

  app.get("/content", { preValidation: guards.signedIn }, async () => contentView(await site.getDoc("content")));

  // Saves the changed texts as the draft (replaces the old draft). An empty list discards the draft.
  app.put<{ Body: { entries: Record<string, Pair> } }>(
    "/content/draft",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["entries"],
          additionalProperties: false,
          properties: {
            entries: { type: "object", maxProperties: 500, additionalProperties: false, patternProperties: { [KEY_PATTERN]: pair } },
          },
        },
      },
    },
    async (req) => {
      const list = mapToContent(req.body.entries);
      return contentView(await site.setDraft("content", list.length ? list : null, who(req)));
    },
  );

  app.delete("/content/draft", { preValidation: guards.editor }, async (req) => contentView(await site.setDraft("content", null, who(req))));

  // ---- Theme Manager: colors, font, logo ----
  const themeView = (d: SiteDoc) => ({ draft: d.draft ?? null, live: d.live ?? null, hasDraft: d.draft !== null, liveUpdatedAt: iso(d.liveUpdatedAt) });

  app.get("/theme", { preValidation: guards.signedIn }, async () => themeView(await site.getDoc("theme")));

  app.put<{ Body: Record<string, unknown> }>(
    "/theme/draft",
    { preValidation: guards.editor, schema: { body: themeSchema } },
    async (req) => themeView(await site.setDraft("theme", req.body, who(req))),
  );

  app.delete("/theme/draft", { preValidation: guards.editor }, async (req) => themeView(await site.setDraft("theme", null, who(req))));

  // ---- Publish: draft -> live for every kind above ----
  async function waiting() {
    const items: { id: string; title: string; meta: string }[] = [];
    for (const id of KIND_IDS) {
      const p = KINDS[id].pending((await site.getDoc(id)).draft);
      if (p) items.push({ id, ...p });
    }
    if (data) {
      const n = (await data.datasets.listDrafts()).length;
      if (n > 0) items.push({ id: DATA_ID, title: n + (n === 1 ? " data set" : " data sets"), meta: "Data Manager - waiting to go live" });
    }
    for (const h of hooks) {
      const p = await h.pending();
      if (p) items.push({ id: h.id, ...p });
    }
    return items;
  }

  app.get("/publish/pending", { preValidation: guards.signedIn }, async () => {
    const items = await waiting();
    return { items, count: items.length };
  });

  // Owner and Editor can publish. Body is optional: { scopes: ["content"] } publishes only those.
  app.post<{ Body?: { scopes?: string[] } }>(
    "/publish",
    { preValidation: [guards.editor, fillBody], schema: { body: scopesBody } },
    async (req, reply) => {
      const wanted = req.body?.scopes;
      const todo = (await waiting()).map((p) => p.id).filter((id) => !wanted || wanted.includes(id));
      if (todo.length === 0) return reply.status(409).send({ error: "Nothing to publish." });
      const published: string[] = [];
      for (const id of todo) {
        const hook = hooks.find((h) => h.id === id);
        if (hook) {
          await hook.publish();
          published.push(id);
          continue;
        }
        if (id === DATA_ID && data) {
          await data.datasets.publishDrafts((await data.datasets.listDrafts()).map((d) => d.id));
          published.push(id);
          continue;
        }
        const doc = await site.getDoc(id);
        const done = await site.publish(id, doc.rev, KINDS[id].promote(doc.live, doc.draft), who(req));
        if (!done) {
          return reply.status(409).send({ error: "This was changed while publishing. Check the drafts and publish again.", published });
        }
        published.push(id);
      }
      return { published };
    },
  );

  // Throws away drafts (all, or only the given scopes).
  app.post<{ Body?: { scopes?: string[] } }>(
    "/publish/discard",
    { preValidation: [guards.editor, fillBody], schema: { body: scopesBody } },
    async (req) => {
      const wanted = req.body?.scopes;
      const discarded: string[] = [];
      let kept = 0;
      for (const p of await waiting()) {
        if (wanted && !wanted.includes(p.id)) continue;
        const hook = hooks.find((h) => h.id === p.id);
        if (hook) {
          await hook.discard();
          discarded.push(p.id);
          continue;
        }
        if (p.id === DATA_ID && data) {
          // Drafts that a shop still points at stay (removing them would leave that shop with nothing).
          const drafts = (await data.datasets.listDrafts()).map((d) => d.id);
          const used = await data.shops.countByDatasets(drafts);
          const free = drafts.filter((id) => !used[id]);
          await data.datasets.deleteDrafts(free);
          kept = drafts.length - free.length;
          if (free.length > 0) discarded.push(DATA_ID);
          continue;
        }
        await site.setDraft(p.id, null, who(req));
        discarded.push(p.id);
      }
      return kept > 0 ? { discarded, datasetsKept: kept } : { discarded };
    },
  );
}
