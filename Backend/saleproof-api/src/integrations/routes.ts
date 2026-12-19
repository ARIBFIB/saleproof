import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { encryptSecret } from "./secrets.ts";
import type { IntegrationRecord, IntegrationStore } from "./store.ts";

const SERVICE = "^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$";
const FIELD = "^[a-z0-9_-]{1,40}$";

const putBody = {
  type: "object",
  required: ["enabled", "values"],
  additionalProperties: false,
  properties: {
    enabled: { type: "boolean" },
    // Every field of the form. For a secret field, an empty text means "keep the saved secret".
    values: { type: "object", maxProperties: 30, additionalProperties: false, patternProperties: { [FIELD]: { type: "string", maxLength: 5000 } } },
    // Which of those fields are secret (the screen knows this from its service list).
    secretKeys: { type: "array", maxItems: 30, uniqueItems: true, items: { type: "string", pattern: FIELD } },
  },
} as const;

// Secrets are never sent back: the screen only learns WHICH secret fields are filled in.
const view = (r: IntegrationRecord) => ({
  id: r.serviceId,
  enabled: r.enabled,
  values: Object.fromEntries(Object.entries(r.values).filter(([k]) => !r.secretKeys.includes(k))),
  secretsSet: r.secretKeys,
  updatedAt: r.updatedAt.toISOString(),
  updatedBy: r.updatedBy,
});

// Owner only (these are keys that can spend money). `secretsKey` is the encryption key from SECRETS_KEY.
export async function integrationRoutes(app: FastifyInstance, store: IntegrationStore, guards: Guards, secretsKey: Buffer | null): Promise<void> {
  const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: SERVICE } } } as const;

  app.get("/integrations", { preValidation: guards.owner }, async () => {
    const items = (await store.list()).map(view);
    return { items, count: items.length, canSaveSecrets: secretsKey !== null };
  });

  app.put<{ Params: { id: string }; Body: { enabled: boolean; values: Record<string, string>; secretKeys?: string[] } }>(
    "/integrations/:id",
    { preValidation: guards.owner, schema: { params: idParams, body: putBody } },
    async (req, reply) => {
      const old = await store.get(req.params.id);
      const secretKeys = req.body.secretKeys ?? [];
      const values: Record<string, string> = {};
      const kept: string[] = [];
      for (const [k, v] of Object.entries(req.body.values)) {
        if (secretKeys.includes(k)) {
          if (v === "") {
            if (old && old.secretKeys.includes(k) && old.values[k]) {
              values[k] = old.values[k];
              kept.push(k);
            }
            continue;
          }
          if (!secretsKey) return reply.status(503).send({ error: "Secrets cannot be saved yet: SECRETS_KEY is not set on the server." });
          values[k] = encryptSecret(secretsKey, v);
          kept.push(k);
        } else if (v !== "") {
          values[k] = v;
        }
      }
      // A secret that the form did not mention stays as it was.
      for (const k of secretKeys) {
        if (!(k in req.body.values) && old && old.secretKeys.includes(k) && old.values[k]) {
          values[k] = old.values[k];
          kept.push(k);
        }
      }
      const rec = await store.upsert({ serviceId: req.params.id, enabled: req.body.enabled, values, secretKeys: [...new Set(kept)], updatedBy: req.user?.email ?? "unknown" });
      return view(rec);
    },
  );

  app.delete<{ Params: { id: string } }>("/integrations/:id", { preValidation: guards.owner, schema: { params: idParams } }, async (req, reply) => {
    if (!(await store.remove(req.params.id))) return reply.status(404).send({ error: "Not found." });
    return reply.status(204).send();
  });
}