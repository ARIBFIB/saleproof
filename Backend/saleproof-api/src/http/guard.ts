import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { currentUser } from "../auth/session.ts";
import type { AuthStore, UserRecord } from "../auth/store.ts";

declare module "fastify" {
  interface FastifyRequest {
    user: UserRecord | null;
  }
}

// Hooks that run before the body is checked, so a visitor who is not signed in always gets 401.
// Put one on a route:  { preValidation: guards.owner }
export type Guards = {
  signedIn: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  editor: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  owner: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
};

export function registerGuards(app: FastifyInstance, store: AuthStore): Guards {
  app.decorateRequest("user", null);

  const signedIn: Guards["signedIn"] = async (req, reply) => {
    const user = await currentUser(store, req);
    if (!user) return void reply.status(401).send({ error: "Please sign in." });
    req.user = user;
  };
  const need = (allowed: string[]): Guards["signedIn"] => async (req, reply) => {
    await signedIn(req, reply);
    if (reply.sent) return;
    if (!req.user || !allowed.includes(req.user.role)) {
      reply.status(403).send({ error: "Your account does not have permission to do this." });
    }
  };
  return { signedIn, editor: need(["Owner", "Editor"]), owner: need(["Owner"]) };
}
