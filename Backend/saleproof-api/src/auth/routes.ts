import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import { bearer, clearedCookie, cookieValue, currentUser, SESSION_COOKIE, sessionCookie, sessionToken, sha } from "./session.ts";
import type { AuthStore, UserRecord } from "./store.ts";
import { createLockout, type Lockout } from "./lockout.ts";

export { currentUser };

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TAB_MS = 12 * 60 * 60 * 1000;

const publicUser = (u: UserRecord) => ({ name: u.name, email: u.email, role: u.role });
const newPassword = { type: "string", minLength: 10, maxLength: 200 } as const;

// secure = the cookie is only sent over https (true when NODE_ENV=production).
export async function authRoutes(app: FastifyInstance, store: AuthStore, guards: Guards, opts: { secure?: boolean; lockout?: Lockout } = {}): Promise<void> {
  // Checked when the email is unknown, so both cases take the same time.
  const dummy = await hashPassword(randomBytes(16).toString("hex"));
  // Too many wrong passwords for one email (from any address) lock that email for a while.
  const lockout = opts.lockout ?? createLockout();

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
      const email = req.body.email.trim().toLowerCase();
      const wait = lockout.wait(email);
      if (wait > 0) {
        reply.header("retry-after", String(wait));
        return reply.status(429).send({ error: "Too many failed attempts. Try again later." });
      }
      const user = await store.findUserByEmail(email);
      // An invited user has no password yet (empty hash), so the dummy is checked instead.
      const good = await verifyPassword(req.body.password, user?.passwordHash || dummy);
      if (!user || !good || !user.active) {
        lockout.fail(email);
        return reply.status(401).send({ error: "Wrong email or password." });
      }
      lockout.clear(email);
      const token = randomBytes(32).toString("base64url");
      await store.createSession(sha(token), user.id, new Date(Date.now() + (req.body.keep ? KEEP_MS : TAB_MS)));
      await store.touchLogin(user.id);
      // The cookie is the safe way (the page cannot read it). The token in the answer stays for now, so the old admin keeps working.
      reply.header("set-cookie", sessionCookie(token, { secure: opts.secure === true, maxAgeSec: req.body.keep ? KEEP_MS / 1000 : undefined }));
      return { token, user: publicUser(user) };
    },
  );

  app.get("/auth/me", { preValidation: guards.signedIn }, async (req) => ({ user: publicUser(req.user as UserRecord) }));

  app.post("/auth/logout", async (req, reply) => {
    const token = bearer(req) || cookieValue(req, SESSION_COOKIE);
    if (token) await store.deleteSession(sha(token));
    reply.header("set-cookie", clearedCookie(opts.secure === true));
    return reply.status(204).send();
  });

  // Signed-in user changes their own password. Other devices are signed out.
  app.post<{ Body: { current: string; password: string } }>(
    "/auth/change-password",
    {
      preValidation: guards.signedIn,
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["current", "password"],
          additionalProperties: false,
          properties: { current: { type: "string", minLength: 1, maxLength: 200 }, password: newPassword },
        },
      },
    },
    async (req, reply) => {
      const user = req.user as UserRecord;
      if (!(await verifyPassword(req.body.current, user.passwordHash))) {
        return reply.status(400).send({ error: "Current password is wrong." });
      }
      await store.setPassword(user.id, await hashPassword(req.body.password));
      await store.deleteSessionsForUser(user.id, sha(sessionToken(req)));
      return reply.status(204).send();
    },
  );

  // Used by invite links and reset links created by an Owner. The token works once.
  app.post<{ Body: { token: string; password: string } }>(
    "/auth/reset-password",
    {
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          required: ["token", "password"],
          additionalProperties: false,
          properties: { token: { type: "string", minLength: 20, maxLength: 200 }, password: newPassword },
        },
      },
    },
    async (req, reply) => {
      const hash = sha(req.body.token);
      const found = (await store.consumeToken("reset", hash)) ?? (await store.consumeToken("invite", hash));
      const user = found ? await store.findUserById(found.userId) : null;
      if (!user || !user.active) return reply.status(400).send({ error: "This link is not valid or has expired." });
      await store.setPassword(user.id, await hashPassword(req.body.password));
      await store.deleteSessionsForUser(user.id);
      return reply.status(204).send();
    },
  );
}
