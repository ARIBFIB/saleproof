import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import { checkSubFormat, cleanCity, ICON_MAX_CHARS, ICON_PATTERN, normalizeSub } from "./rules.ts";
import { DuplicateSubError, type ShopListQuery, type ShopPatch, type ShopRecord, type ShopStatus, type ShopStore } from "./store.ts";

// Only what shops need from the Data Manager: does this data set exist?
type DatasetCheck = { datasetExists(id: string): Promise<boolean> };

const STATUSES = ["live", "pending", "paused"];
const SORTS = ["name", "-name", "sub", "-sub", "city", "-city", "createdAt", "-createdAt"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
// null comes first: with type coercion on, null would otherwise turn into an empty string.
const nullableIcon = { anyOf: [{ type: "null" }, { type: "string", maxLength: ICON_MAX_CHARS, pattern: ICON_PATTERN }] } as const;
const nullableId = { anyOf: [{ type: "null" }, { type: "string", minLength: 1, maxLength: 64 }] } as const;

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Subdomain Manager screen uses (id, name, city, sub, status, created, icon).
function view(s: ShopRecord) {
  return {
    id: s.id,
    name: s.name,
    city: s.city || "-",
    sub: s.sub,
    status: s.status,
    created: day(s.createdAt),
    createdAt: s.createdAt ? s.createdAt.toISOString() : null,
    datasetId: s.datasetId,
    ...(s.icon ? { icon: s.icon } : {}),
  };
}

export async function shopRoutes(app: FastifyInstance, shops: ShopStore, guards: Guards, datasets?: DatasetCheck): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; status?: ShopStatus } }>(
    "/shops",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "-createdAt" },
            search: { type: "string", maxLength: 100 },
            status: { type: "string", enum: STATUSES },
          },
        },
      },
    },
    async (req) => {
      const q: ShopListQuery = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, byStatus] = await Promise.all([shops.listShops(q), shops.countByStatus()]);
      // counts are for all shops (not only this page or filter): they feed the numbers at the top of the screen.
      const counts = { total: byStatus.live + byStatus.pending + byStatus.paused, ...byStatus };
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), counts };
    },
  );

  // Live check while typing a subdomain. exceptId = the shop being edited.
  app.get<{ Querystring: { sub: string; exceptId?: string } }>(
    "/shops/check-sub",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          required: ["sub"],
          additionalProperties: false,
          properties: { sub: { type: "string", maxLength: 100 }, exceptId: { type: "string", pattern: "^[a-f0-9]{24}$" } },
        },
      },
    },
    async (req) => {
      const sub = normalizeSub(req.query.sub);
      const bad = checkSubFormat(sub);
      if (bad) return { ok: false, error: bad };
      const hit = await shops.findShopBySub(sub);
      if (hit && hit.id !== req.query.exceptId) return { ok: false, error: "This subdomain is already taken." };
      return { ok: true, error: "" };
    },
  );

  app.get<{ Params: { id: string } }>("/shops/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const shop = await shops.findShop(req.params.id);
    if (!shop) return reply.status(404).send({ error: "Shop not found." });
    return { shop: view(shop) };
  });

  // New shops start as "pending". Owner and Editor can add, change and remove shops.
  app.post<{ Body: { name: string; city?: string; sub: string; icon?: string | null } }>(
    "/shops",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["name", "sub"],
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            city: { type: "string", maxLength: 60 },
            sub: { type: "string", minLength: 1, maxLength: 100 },
            icon: nullableIcon,
          },
        },
      },
    },
    async (req, reply) => {
      const name = req.body.name.trim();
      if (name.length < 2) return reply.status(400).send({ error: "Enter the shop name." });
      const sub = normalizeSub(req.body.sub);
      const bad = checkSubFormat(sub);
      if (bad) return reply.status(400).send({ error: bad });
      try {
        const shop = await shops.createShop({ name, city: cleanCity(req.body.city ?? ""), sub, icon: req.body.icon ?? null });
        return reply.status(201).send({ shop: view(shop) });
      } catch (err) {
        if (err instanceof DuplicateSubError) return reply.status(409).send({ error: err.message });
        throw err;
      }
    },
  );

  app.patch<{ Params: { id: string }; Body: { name?: string; city?: string; sub?: string; status?: ShopStatus; icon?: string | null; datasetId?: string | null } }>(
    "/shops/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            city: { type: "string", maxLength: 60 },
            sub: { type: "string", minLength: 1, maxLength: 100 },
            status: { type: "string", enum: STATUSES },
            icon: nullableIcon,
            datasetId: nullableId,
          },
        },
      },
    },
    async (req, reply) => {
      const patch: ShopPatch = {};
      const b = req.body;
      if (b.name !== undefined) {
        patch.name = b.name.trim();
        if (patch.name.length < 2) return reply.status(400).send({ error: "Enter the shop name." });
      }
      if (b.city !== undefined) patch.city = cleanCity(b.city);
      if (b.sub !== undefined) {
        patch.sub = normalizeSub(b.sub);
        const bad = checkSubFormat(patch.sub);
        if (bad) return reply.status(400).send({ error: bad });
      }
      if (b.status !== undefined) patch.status = b.status;
      if (b.icon !== undefined) patch.icon = b.icon;
      if (b.datasetId !== undefined) {
        // Without the Data Manager connected (tests), any id is accepted as before.
        if (b.datasetId !== null && datasets && !(await datasets.datasetExists(b.datasetId))) {
          return reply.status(400).send({ error: "That data set does not exist." });
        }
        patch.datasetId = b.datasetId;
      }
      try {
        const shop = await shops.updateShop(req.params.id, patch);
        if (!shop) return reply.status(404).send({ error: "Shop not found." });
        return { shop: view(shop) };
      } catch (err) {
        if (err instanceof DuplicateSubError) return reply.status(409).send({ error: err.message });
        throw err;
      }
    },
  );

  app.delete<{ Params: { id: string } }>("/shops/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await shops.deleteShop(req.params.id))) return reply.status(404).send({ error: "Shop not found." });
    return reply.status(204).send();
  });
}
