import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { hashPassword, verifyPassword } from "./password.ts";
import type { AuthStore, UserRecord } from "./store.ts";

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TAB_MS = 12 * 60 * 60 * 1000;

const sha = (token: string) => createHash("sha256").update(token).digest("hex");
const publicUser = (u: UserRecord) => ({ name: u.name, email: u.email, role: u.role });

function bearer(req: FastifyRequest): string {
  const h = req.headers.authorization ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

// The signed-in user of a request, or null. Later modules use this to protect their routes.
export async function currentUser(store: AuthStore, req: FastifyRequest): Promise<UserRecord | null> {
  const token = bearer(req);
  if (!token) return null;
  const session = await store.findSession(sha(token));
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const user = await store.findUserById(session.userId);
  return user && user.active ? user : null;
}

export async function authRoutes(app: FastifyInstance, store: AuthStore): Promise<void> {
  // Checked when the email is unknown, so both cases take the same time.
  const dummy = await hashPassword(randomBytes(16).toString("hex"));

  app.post<{ Body: { email: string; password: string; keep?: boolean } }>(
    "/auth/login",
    {
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["email", "password"],
          additionalProperties: false,
          properties: {
            email: { type: "string", maxLength: 200 },
            password: { type: "string", minLength: 1, maxLength: 200 },
            keep: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const user = await store.findUserByEmail(req.body.email.trim().toLowerCase());
      const good = await verifyPassword(req.body.password, user?.passwordHash ?? dummy);
      if (!user || !good || !user.active) return reply.status(401).send({ error: "Wrong email or password." });
      const token = randomBytes(32).toString("base64url");
      await store.createSession(sha(token), user.id, new Date(Date.now() + (req.body.keep ? KEEP_MS : TAB_MS)));
      return { token, user: publicUser(user) };
    },
  );

  app.get("/auth/me", async (req, reply) => {
    const user = await currentUser(store, req);
    if (!user) return reply.status(401).send({ error: "Please sign in." });
    return { user: publicUser(user) };
  });

  app.post("/auth/logout", async (req, reply) => {
    const token = bearer(req);
    if (token) await store.deleteSession(sha(token));
    return reply.status(204).send();
  });
}
