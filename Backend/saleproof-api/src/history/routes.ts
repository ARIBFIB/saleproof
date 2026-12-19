import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { KIND_IDS, KINDS } from "../site/kinds.ts";
import type { SiteStore } from "../site/store.ts";
import type { HistoryStore } from "./store.ts";

const ID = "^[a-f0-9]{24}$";

// `site` must be the store wrapped with withHistory, so a rollback is itself recorded.
export async function historyRoutes(app: FastifyInstance, site: SiteStore, history: HistoryStore, guards: Guards): Promise<void> {
  const who = (req: { user: { email: string } | null }) => req.user?.email ?? "unknown";

  app.get<{ Querystring: { key?: string; limit?: number } }>(
    "/publish/history",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: { key: { type: "string", enum: KIND_IDS }, limit: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
        },
      },
    },
    async (req) => {
      const items = await history.list(req.query.key ?? null, req.query.limit ?? 20);
      return { items: items.map((e) => ({ id: e.id, key: e.key, by: e.by, at: e.at.toISOString() })) };
    },
  );

  // What that version looked like (in the same shape as GET /content, /theme ...).
  app.get<{ Params: { id: string } }>(
    "/publish/history/:id",
    { preValidation: guards.signedIn, schema: { params: { type: "object", properties: { id: { type: "string", pattern: ID } } } } },
    async (req, reply) => {
      const e = await history.find(req.params.id);
      const kind = e ? KINDS[e.key] : undefined;
      if (!e || !kind) return reply.status(404).send({ error: "Version not found." });
      return { id: e.id, key: e.key, by: e.by, at: e.at.toISOString(), live: kind.toApi(e.live) };
    },
  );

  // Puts an older version live again. A draft that is waiting is kept.
  app.post<{ Params: { id: string } }>(
    "/publish/history/:id/rollback",
    { preValidation: guards.editor, schema: { params: { type: "object", properties: { id: { type: "string", pattern: ID } } } } },
    async (req, reply) => {
      const e = await history.find(req.params.id);
      if (!e || !KINDS[e.key]) return reply.status(404).send({ error: "Version not found." });
      const doc = await site.getDoc(e.key);
      const done = await site.publish(e.key, doc.rev, e.live, who(req));
      if (!done) return reply.status(409).send({ error: "This was changed just now. Try again." });
      if (doc.draft !== null) await site.setDraft(e.key, doc.draft, who(req));
      return { key: e.key, restored: e.id };
    },
  );
}
