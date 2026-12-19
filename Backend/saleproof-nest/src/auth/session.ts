import { createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";

export const sha = (token: string) => createHash("sha256").update(token).digest("hex");

export function bearer(req: Pick<FastifyRequest, "headers">): string {
  const h = req.headers.authorization ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
