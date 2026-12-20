import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import type { ShopStore } from "../shops/store.ts";
import { checkMap, checkOptions, DEFAULT_OPTIONS, fieldKeys, LAYOUT_IDS, MAX_ROWS, VIEWS, type DatasetOptions, type Row } from "./layouts.ts";
import type { DatasetRecord, DatasetStore } from "./store.ts";

const SORTS = ["name", "-name", "createdAt", "-createdAt", "records", "-records"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const mapSchema = { type: "object", maxProperties: 12, additionalProperties: { type: "string", maxLength: 100 } } as const;
const optionsSchema = {
  type: "object",
  required: ["view"],
  additionalProperties: false,
  properties: { view: { type: "string", enum: [...VIEWS] }, button: { type: "string", maxLength: 30 } },
} as const;

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Data Manager screen uses (id, name, layout, map, fields, created, published) plus counts.
function view(d: DatasetRecord, shops = 0) {
  return {
    id: d.id,
    name: d.name,
    layout: d.layout,
    map: d.map,
    options: d.options,
    fields: d.fields,
    records: d.records,
    created: day(d.createdAt),
    createdAt: d.createdAt ? d.createdAt.toISOString() : null,
    published: d.published,
    publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null,
    shops,
  };
}

export async function dataRoutes(app: FastifyInstance, datasets: DatasetStore, shops: ShopStore, guards: Guards): Promise<void> {
  const shopCounts = (ids: string[]) => shops.countByDatasets(ids);

  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; layout?: string; status?: "draft" | "published" } }>(
    "/datasets",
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
            layout: { type: "string", enum: LAYOUT_IDS },
            status: { type: "string", enum: ["draft", "published"] },
          },
        },
      },
    },
    async (req) => {
      const q = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, stats] = await Promise.all([datasets.listDatasets(q), datasets.stats()]);
      const used = await shopCounts(items.map((i) => i.id));
      // stats are for all data sets (not only this page or filter): they feed the numbers at the top of the screen.
      return { items: items.map((i) => view(i, used[i.id] ?? 0)), ...pageMeta(q.page, q.limit, total), stats };
    },
  );

  // One data set with all its records (for the preview and for the client site).
  app.get<{ Params: { id: string } }>("/datasets/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const d = await datasets.findDataset(req.params.id);
    if (!d) return reply.status(404).send({ error: "Data set not found." });
    const used = await shopCounts([d.id]);
    return { dataset: { ...view(d, used[d.id] ?? 0), rows: d.rows } };
  });

  // New data always starts as a draft. It goes live through Publish Center.
  app.post<{ Body: { name: string; layout: string; map?: Record<string, string>; options?: DatasetOptions; rows: Row[] } }>(
    "/datasets",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["name", "layout", "rows"],
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            layout: { type: "string", enum: LAYOUT_IDS },
            map: mapSchema,
            options: optionsSchema,
            rows: { type: "array", minItems: 1, maxItems: MAX_ROWS, items: { type: "object" } },
          },
        },
      },
    },
    async (req, reply) => {
      const name = req.body.name.trim();
      if (name.length < 2) return reply.status(400).send({ error: "Enter a name for this data." });
      const keys = fieldKeys(req.body.rows);
      if (keys.length === 0) return reply.status(400).send({ error: "The records have no fields." });
      const map = req.body.map ?? {};
      const bad = checkMap(req.body.layout, map, keys);
      if (bad) return reply.status(400).send({ error: bad });
      const badOptions = checkOptions(req.body.layout, req.body.options);
      if (badOptions) return reply.status(400).send({ error: badOptions });
      // A custom data set always has options (the default is a plain list).
      const options = req.body.layout === "custom" ? (req.body.options ?? DEFAULT_OPTIONS) : null;
      const d = await datasets.createDataset({
        name,
        layout: req.body.layout,
        map,
        rows: req.body.rows,
        fields: keys.length,
        options,
        by: req.user?.email ?? "unknown",
      });
      return reply.status(201).send({ dataset: view(d) });
    },
  );

  // Name, format and field match of a draft. Published data cannot be changed.
  app.patch<{ Params: { id: string }; Body: { name?: string; layout?: string; map?: Record<string, string>; options?: DatasetOptions } }>(
    "/datasets/:id",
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
            layout: { type: "string", enum: LAYOUT_IDS },
            map: mapSchema,
            options: optionsSchema,
          },
        },
      },
    },
    async (req, reply) => {
      const current = await datasets.findDataset(req.params.id);
      if (!current) return reply.status(404).send({ error: "Data set not found." });
      if (current.published) return reply.status(409).send({ error: "Published data cannot be changed." });
      const b = req.body;
      const patch: { name?: string; layout?: string; map?: Record<string, string>; options?: DatasetOptions | null } = {};
      if (b.name !== undefined) {
        patch.name = b.name.trim();
        if (patch.name.length < 2) return reply.status(400).send({ error: "Enter a name for this data." });
      }
      const layout = b.layout ?? current.layout;
      if (b.layout !== undefined && b.layout !== current.layout) {
        // The old match belongs to the old format, so a new one must be given with it.
        if (b.map === undefined) return reply.status(400).send({ error: "Send the field match together with a new format." });
        patch.layout = b.layout;
      }
      if (b.map !== undefined) {
        const bad = checkMap(layout, b.map, fieldKeys(current.rows));
        if (bad) return reply.status(400).send({ error: bad });
        patch.map = b.map;
      }
      if (b.options !== undefined) {
        const bad = checkOptions(layout, b.options);
        if (bad) return reply.status(400).send({ error: bad });
        patch.options = b.options;
      } else if (patch.layout !== undefined) {
        // Options belong to the "custom" format: leaving it clears them, entering it starts with the default.
        patch.options = patch.layout === "custom" ? DEFAULT_OPTIONS : null;
      }
      const d = await datasets.updateDraft(req.params.id, patch);
      // Published by someone else while this request was running.
      if (!d) return reply.status(409).send({ error: "Published data cannot be changed." });
      const used = await shopCounts([d.id]);
      return { dataset: view(d, used[d.id] ?? 0) };
    },
  );

  // A data set that a shop still shows is not removed. Change that shop's data first (Subdomain Manager).
  app.delete<{ Params: { id: string } }>("/datasets/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await datasets.datasetExists(req.params.id))) return reply.status(404).send({ error: "Data set not found." });
    const used = (await shopCounts([req.params.id]))[req.params.id] ?? 0;
    if (used > 0) {
      return reply.status(409).send({ error: "This data is used by " + used + (used === 1 ? " shop" : " shops") + ". Change their data first." });
    }
    if (!(await datasets.deleteDataset(req.params.id))) return reply.status(404).send({ error: "Data set not found." });
    return reply.status(204).send();
  });
}
