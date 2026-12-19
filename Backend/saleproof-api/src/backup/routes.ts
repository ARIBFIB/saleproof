import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { KIND_IDS, KINDS } from "../site/kinds.ts";
import type { SiteStore } from "../site/store.ts";

const FORMAT = "saleproof-backup";

// Backup of the site settings (content, theme, features, ads). Shops, data sets, files and users live in the
// database and uploads folder: back those up from MongoDB Atlas and the UPLOAD_DIR folder.
// Restore never goes straight to the live site. It saves the backup as drafts, and Publish Center then publishes them.
export async function backupRoutes(app: FastifyInstance, site: SiteStore, guards: Guards): Promise<void> {
  const who = (req: { user: { email: string } | null }) => req.user?.email ?? "unknown";

  app.get("/backup", { preValidation: guards.owner }, async (_req, reply) => {
    const docs = [];
    for (const key of KIND_IDS) {
      const d = await site.getDoc(key);
      docs.push({ key, live: d.live, draft: d.draft });
    }
    reply.header("Content-Disposition", 'attachment; filename="saleproof-backup.json"');
    return { format: FORMAT, version: 1, createdAt: new Date().toISOString(), docs };
  });

  app.post<{ Body: { format: string; version: number; docs: { key: string; live?: unknown; draft?: unknown }[] } }>(
    "/backup/restore",
    {
      preValidation: guards.owner,
      schema: {
        body: {
          type: "object",
          required: ["format", "version", "docs"],
          properties: {
            format: { type: "string", const: FORMAT },
            version: { type: "integer", const: 1 },
            createdAt: { type: "string" },
            docs: {
              type: "array",
              maxItems: 20,
              items: { type: "object", required: ["key"], additionalProperties: false, properties: { key: { type: "string", enum: KIND_IDS }, live: {}, draft: {} } },
            },
          },
        },
      },
    },
    async (req) => {
      const restored: string[] = [];
      for (const d of req.body.docs) {
        // The live copy of the backup becomes the draft. A kind with nothing live in the backup keeps its saved draft.
        const value = d.live ?? d.draft ?? null;
        if (value === null) continue;
        if (KINDS[d.key].pending(value) === null) continue;
        await site.setDraft(d.key, value, who(req));
        restored.push(d.key);
      }
      return { restoredAsDrafts: restored };
    },
  );
}
