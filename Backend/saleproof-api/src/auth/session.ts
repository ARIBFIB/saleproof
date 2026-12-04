import { createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { AuthStore, UserRecord } from "./store.ts";

export const sha = (token: string) => createHash("sha256").update(token).digest("hex");

export function bearer(req: FastifyRequest): string {
  const h = req.headers.authorization ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

// The signed-in user of a request, or null.
export async function currentUser(store: AuthStore, req: FastifyRequest): Promise<UserRecord | null> {
  const token = bearer(req);
  if (!token) return null;
  const session = await store.findSession(sha(token));
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const user = await store.findUserById(session.userId);
  return user && user.active ? user : null;
}
