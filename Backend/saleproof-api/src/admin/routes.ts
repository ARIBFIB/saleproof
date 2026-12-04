import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sha } from "../auth/session.ts";
import { statusOf, DuplicateEmailError, type AdminStore, type AuthStore, type Permissions, type Role, type UserListQuery, type UserRecord, type UserStatus } from "../auth/store.ts";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";

const INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_MS = 60 * 60 * 1000;
const ROLES = ["Owner", "Editor", "Viewer"];
const SORTS = ["name", "-name", "email", "-email", "createdAt", "-createdAt", "lastLoginAt", "-lastLoginAt"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Admin Users screen already uses (id, name, email, role, status, last).
function view(u: UserRecord) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: statusOf(u),
    last: day(u.lastLoginAt),
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
  };
}

const isActiveOwner = (u: UserRecord) => u.role === "Owner" && statusOf(u) === "active";
const conflict = (reply: { status(n: number): { send(b: unknown): unknown } }, error: string) => reply.status(409).send({ error });

export async function adminRoutes(app: FastifyInstance, auth: AuthStore, admin: AdminStore, guards: Guards): Promise<void> {
  async function issueToken(user: UserRecord) {
    const kind = user.passwordHash ? "reset" : "invite";
    const expiresAt = new Date(Date.now() + (kind === "reset" ? RESET_MS : INVITE_MS));
    const token = randomBytes(32).toString("base64url");
    await auth.createToken(kind, sha(token), user.id, expiresAt);
    return { token, kind, expiresAt: expiresAt.toISOString() };
  }

  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; role?: Role; status?: UserStatus } }>(
    "/admin/users",
    {
      preValidation: guards.owner,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "name" },
            search: { type: "string", maxLength: 100 },
            role: { type: "string", enum: ROLES },
            status: { type: "string", enum: ["active", "invited", "disabled"] },
          },
        },
      },
    },
    async (req) => {
      const q: UserListQuery = { ...req.query, search: req.query.search?.trim() || undefined };
      const { items, total } = await admin.listUsers(q);
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total) };
    },
  );

  // Adds a user as "invited" and returns a one-time link token. Sending it to the person is up to the Owner.
  app.post<{ Body: { email: string; name: string; role: Role } }>(
    "/admin/users",
    {
      preValidation: guards.owner,
      schema: {
        body: {
          type: "object",
          required: ["email", "name", "role"],
          additionalProperties: false,
          properties: {
            email: { type: "string", format: "email", maxLength: 200 },
            name: { type: "string", minLength: 1, maxLength: 80 },
            role: { type: "string", enum: ROLES },
          },
        },
      },
    },
    async (req, reply) => {
      const name = req.body.name.trim();
      if (!name) return reply.status(400).send({ error: "Name is required." });
      try {
        const user = await admin.createUser({ email: req.body.email.trim().toLowerCase(), name, role: req.body.role });
        return reply.status(201).send({ user: view(user), invite: await issueToken(user) });
      } catch (err) {
        if (err instanceof DuplicateEmailError) return conflict(reply, err.message);
        throw err;
      }
    },
  );

  app.patch<{ Params: { id: string }; Body: { name?: string; role?: Role; active?: boolean } }>(
    "/admin/users/:id",
    {
      preValidation: guards.owner,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            role: { type: "string", enum: ROLES },
            active: { type: "boolean" },
          },
        },
      },
    },
    async (req, reply) => {
      const target = await auth.findUserById(req.params.id);
      if (!target) return reply.status(404).send({ error: "User not found." });
      const patch = { ...req.body, ...(req.body.name !== undefined ? { name: req.body.name.trim() } : {}) };
      if (patch.name === "") return reply.status(400).send({ error: "Name is required." });

      const changesAccess = (patch.role !== undefined && patch.role !== target.role) || (patch.active !== undefined && patch.active !== target.active);
      if (changesAccess && target.id === req.user?.id) return conflict(reply, "You cannot change your own role or disable your own account.");
      const losesOwner = isActiveOwner(target) && ((patch.role !== undefined && patch.role !== "Owner") || patch.active === false);
      if (losesOwner && (await admin.countActiveOwners()) <= 1) return conflict(reply, "At least one active Owner is required.");

      const updated = await admin.updateUser(target.id, patch);
      if (!updated) return reply.status(404).send({ error: "User not found." });
      // Role changes apply on the next request. A blocked user is signed out everywhere.
      if (patch.active === false) await auth.deleteSessionsForUser(target.id);
      return { user: view(updated) };
    },
  );

  app.delete<{ Params: { id: string } }>("/admin/users/:id", { preValidation: guards.owner, schema: { params: idParams } }, async (req, reply) => {
    const target = await auth.findUserById(req.params.id);
    if (!target) return reply.status(404).send({ error: "User not found." });
    if (target.id === req.user?.id) return conflict(reply, "You cannot delete your own account.");
    if (isActiveOwner(target) && (await admin.countActiveOwners()) <= 1) return conflict(reply, "At least one active Owner is required.");
    await admin.deleteUser(target.id);
    return reply.status(204).send();
  });

  // New invite link (no password yet) or reset link (has a password). Shown once.
  app.post<{ Params: { id: string } }>("/admin/users/:id/link", { preValidation: guards.owner, schema: { params: idParams } }, async (req, reply) => {
    const target = await auth.findUserById(req.params.id);
    if (!target) return reply.status(404).send({ error: "User not found." });
    if (!target.active) return conflict(reply, "This user is disabled. Enable the account first.");
    return reply.status(201).send(await issueToken(target));
  });

  // ---- Page access: which pages Editor / Viewer may not open ----
  app.get("/admin/permissions", { preValidation: guards.signedIn }, async () => ({ permissions: await admin.getPermissions() }));

  app.put<{ Body: Permissions }>(
    "/admin/permissions",
    {
      preValidation: guards.owner,
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            Editor: { type: "array", maxItems: 60, items: { type: "string", pattern: "^/[a-z0-9/-]{0,60}$" } },
            Viewer: { type: "array", maxItems: 60, items: { type: "string", pattern: "^/[a-z0-9/-]{0,60}$" } },
          },
        },
      },
    },
    async (req) => {
      const clean: Permissions = {};
      for (const role of ["Editor", "Viewer"] as const) {
        const list = req.body[role];
        if (list) clean[role] = [...new Set(list)];
      }
      await admin.setPermissions(clean);
      return { permissions: clean };
    },
  );
}
