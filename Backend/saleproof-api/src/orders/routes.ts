import { Decimal } from "decimal.js";
import type { FastifyInstance } from "fastify";
import { newId } from "../files/id.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import type { ShopStore } from "../shops/store.ts";
import { ORDER_KINDS, ORDER_STATUSES, type OrderItem, type OrderKind, type OrderRecord, type OrderStatus, type OrderStore } from "./store.ts";

const SORTS = ["createdAt", "-createdAt", "total", "-total", "name", "-name"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
const subParams = { type: "object", required: ["sub"], properties: { sub: { type: "string", pattern: "^[A-Za-z0-9-]{3,30}$" } } } as const;
const EXPORT_MAX = 5000;
const MAX_TOTAL = 1_000_000_000;

// Same shape the Orders screen will use.
function view(o: OrderRecord) {
  return {
    id: o.id,
    ref: o.ref,
    shopId: o.shopId,
    shopName: o.shopName,
    shopSub: o.shopSub,
    kind: o.kind,
    status: o.status,
    name: o.name,
    phone: o.phone,
    email: o.email,
    message: o.message,
    items: o.items,
    total: o.total,
    note: o.note,
    createdAt: o.createdAt ? o.createdAt.toISOString() : null,
    updatedAt: o.updatedAt ? o.updatedAt.toISOString() : null,
  };
}

// Prices are added with exact decimal maths (0.1 + 0.2 stays 0.3). The visitor's own total is never trusted.
export function totalOf(items: OrderItem[]): number {
  return items
    .reduce((sum, i) => sum.plus(new Decimal(i.price).times(i.qty)), new Decimal(0))
    .toDecimalPlaces(2)
    .toNumber();
}

// A cell that starts with = + - or @ can run as a formula when the file is opened in Excel. A leading ' stops that.
export const safeCell = (v: string): string => (/^[=+\-@\t\r]/.test(v) ? "'" + v : v);

// One CSV cell: wrapped in quotes when it holds a comma, a quote or a line break; quotes are doubled.
export const csvCell = (v: string | number): string => {
  const t = String(v);
  return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

export async function orderRoutes(app: FastifyInstance, orders: OrderStore, shops: ShopStore | undefined, guards: Guards): Promise<void> {
  type ListQuery = { page: number; limit: number; sort: string; search?: string; kind?: OrderKind; status?: OrderStatus; shop?: string };
  const filterQuery = {
    search: { type: "string", maxLength: 100 },
    kind: { type: "string", enum: [...ORDER_KINDS] },
    status: { type: "string", enum: [...ORDER_STATUSES] },
    shop: { type: "string", pattern: "^[a-f0-9]{24}$" },
  } as const;
  const filterOf = (q: ListQuery) => ({ search: q.search?.trim() || undefined, kind: q.kind, status: q.status, shopId: q.shop });

  app.get<{ Querystring: ListQuery }>(
    "/orders",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { ...pageQuerySchema, sort: { type: "string", enum: SORTS, default: "-createdAt" }, ...filterQuery },
        },
      },
    },
    async (req) => {
      const q = req.query;
      const [{ items, total }, stats] = await Promise.all([
        orders.listOrders({ ...filterOf(q), page: q.page, limit: q.limit, sort: q.sort }),
        orders.stats(q.shop),
      ]);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), stats };
    },
  );

  // A CSV file for Excel or Google Sheets. Uses the same filters as the list.
  app.get<{ Querystring: ListQuery }>(
    "/orders/export.csv",
    { preValidation: guards.signedIn, schema: { querystring: { type: "object", additionalProperties: false, properties: { ...filterQuery } } } },
    async (req, reply) => {
      const rows = await orders.exportOrders(filterOf(req.query), EXPORT_MAX);
      const columns = ["Ref", "Date", "Shop", "Type", "Status", "Name", "Phone", "Email", "Message", "Items", "Total", "Note"];
      const lines = rows.map((o) =>
        [
          o.ref,
          o.createdAt ? o.createdAt.toISOString() : "",
          safeCell(o.shopName),
          o.kind,
          o.status,
          safeCell(o.name),
          safeCell(o.phone),
          safeCell(o.email),
          safeCell(o.message),
          safeCell(o.items.map((i) => i.title + " x" + i.qty + " @ " + i.price).join("; ")),
          o.total,
          safeCell(o.note),
        ]
          .map(csvCell)
          .join(","),
      );
      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", 'attachment; filename="orders.csv"')
        .header("cache-control", "no-store")
        .send("\uFEFF" + [columns.join(","), ...lines].join("\r\n") + "\r\n");
    },
  );

  app.get<{ Params: { id: string } }>("/orders/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const o = await orders.findOrder(req.params.id);
    if (!o) return reply.status(404).send({ error: "Order not found." });
    return { order: view(o) };
  });

  // Mark as seen / done, or write a private note.
  app.patch<{ Params: { id: string }; Body: { status?: OrderStatus; note?: string } }>(
    "/orders/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: { status: { type: "string", enum: [...ORDER_STATUSES] }, note: { type: "string", maxLength: 1000 } },
        },
      },
    },
    async (req, reply) => {
      const patch: { status?: OrderStatus; note?: string } = {};
      if (req.body.status) patch.status = req.body.status;
      if (req.body.note !== undefined) patch.note = req.body.note.trim();
      const o = await orders.updateOrder(req.params.id, patch);
      if (!o) return reply.status(404).send({ error: "Order not found." });
      return { order: view(o) };
    },
  );

  app.delete<{ Params: { id: string } }>("/orders/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await orders.deleteOrder(req.params.id))) return reply.status(404).send({ error: "Order not found." });
    return reply.status(204).send();
  });

  // What a visitor sends from a live shop (no sign-in). A paused, pending or unknown shop answers 404.
  // The `website` field is a trap for bots: people never see it, so when it is filled we pretend it worked and keep nothing.
  if (shops) {
    app.post<{
      Params: { sub: string };
      Body: { kind: OrderKind; name: string; phone?: string; email?: string; message?: string; items?: OrderItem[]; website?: string };
    }>(
      "/public/shops/:sub/orders",
      {
        schema: {
          params: subParams,
          body: {
            type: "object",
            required: ["kind", "name"],
            additionalProperties: false,
            properties: {
              kind: { type: "string", enum: [...ORDER_KINDS] },
              name: { type: "string", minLength: 1, maxLength: 80 },
              phone: { type: "string", maxLength: 30, pattern: "^(|[0-9+()\\-\\s]{6,30})$" },
              email: { type: "string", maxLength: 120, pattern: "^(|[^\\s@]+@[^\\s@]+\\.[^\\s@]+)$" },
              message: { type: "string", maxLength: 1000 },
              items: {
                type: "array",
                maxItems: 50,
                items: {
                  type: "object",
                  required: ["title", "qty", "price"],
                  additionalProperties: false,
                  properties: {
                    title: { type: "string", minLength: 1, maxLength: 120 },
                    qty: { type: "integer", minimum: 1, maximum: 999 },
                    price: { type: "number", minimum: 0, maximum: 10_000_000 },
                  },
                },
              },
              website: { type: "string", maxLength: 200 },
            },
          },
        },
        config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      },
      async (req, reply) => {
        const b = req.body;
        if (b.website) return reply.status(201).send({ ok: true, ref: "SP-000000" });
        const shop = await shops.findShopBySub(req.params.sub.toLowerCase());
        if (!shop || shop.status !== "live") return reply.status(404).send({ error: "Shop not found." });
        const name = b.name.trim();
        const phone = (b.phone ?? "").trim();
        const email = (b.email ?? "").trim();
        const items = (b.items ?? []).map((i) => ({ title: i.title.trim(), qty: i.qty, price: new Decimal(i.price).toDecimalPlaces(2).toNumber() }));
        if (name.length < 2) return reply.status(400).send({ error: "Enter your name (at least 2 characters)." });
        if (!phone && !email) return reply.status(400).send({ error: "Enter a phone number or an email so the shop can reach you." });
        if (b.kind === "order" && items.length === 0) return reply.status(400).send({ error: "An order needs at least one item." });
        if (items.some((i) => i.title === "")) return reply.status(400).send({ error: "Every item needs a name." });
        const total = totalOf(items);
        if (total > MAX_TOTAL) return reply.status(400).send({ error: "The total is too large." });
        const o = await orders.createOrder({
          id: newId(),
          shopId: shop.id,
          shopName: shop.name,
          shopSub: shop.sub,
          kind: b.kind,
          name,
          phone,
          email,
          message: (b.message ?? "").trim(),
          items,
          total,
        });
        return reply.status(201).send({ ok: true, ref: o.ref });
      },
    );
  }
}
