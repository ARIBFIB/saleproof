# change35.ps1 - Backend step 3: Content Manager + Theme API with draft / publish
# New: GET /content, PUT/DELETE /content/draft, GET /theme, PUT/DELETE /theme/draft,
#      GET /publish/pending, POST /publish, POST /publish/discard.
# Also fixed: a visitor who is not signed in now always gets 401 (before, a bad body gave 400 first).
# Needs change33 and change34 first.
# Nothing is deleted. Old files are copied to Backend\saleproof-api\_backup\change35-<time> first.
# If typecheck or tests fail, the old files are put back automatically.
# No new npm packages. Run from saleproof-admin:  powershell -ExecutionPolicy Bypass -File .\change35.ps1

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$api = Join-Path (Split-Path -Parent (Split-Path -Parent $here)) 'Backend\saleproof-api'
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Read-Lf([string]$p) { [IO.File]::ReadAllText($p).Replace("`r`n", "`n") }

foreach ($f in @('src\app.ts', 'src\server.ts', 'src\shops\routes.ts')) {
    if (-not (Test-Path -LiteralPath (Join-Path $api $f))) { Write-Host "Not found: $(Join-Path $api $f). Run change33.ps1 and change34.ps1 first." -ForegroundColor Red; exit 1 }
}
$appText = Read-Lf (Join-Path $api 'src\app.ts')
$srvText = Read-Lf (Join-Path $api 'src\server.ts')
$shopText = Read-Lf (Join-Path $api 'src\shops\routes.ts')
if ($appText.Contains('siteRoutes')) { Write-Host "change35 is already applied. Nothing changed." -ForegroundColor Yellow; exit 0 }
if (-not ($appText.Contains('shopRoutes') -and $srvText.Contains('shops: mongoShopStore') -and $shopText.Contains('preHandler: guards'))) {
    Write-Host "Your backend files are different from what this change expects. Nothing changed. Send me src\app.ts, src\server.ts and src\shops\routes.ts." -ForegroundColor Red
    exit 1
}

$files = [ordered]@{}
$files['src\site\store.ts'] = @'
// One "document" per kind of site setting (content, theme, later features, components...).
// Each has a draft (what the admin is editing) and a live copy (what visitors see).
export type SiteDoc = {
  key: string;
  draft: unknown | null;
  live: unknown | null;
  rev: number;
  draftUpdatedAt: Date | null;
  liveUpdatedAt: Date | null;
  liveBy: string | null;
};

export type SiteStore = {
  getDoc(key: string): Promise<SiteDoc>;
  // Replaces the draft (null = discard it).
  setDraft(key: string, draft: unknown | null, by: string): Promise<SiteDoc>;
  // Makes `live` the live copy and clears the draft, only if nobody changed the doc since `rev` was read.
  publish(key: string, rev: number, live: unknown, by: string): Promise<SiteDoc | null>;
};
'@

$files['src\site\mongoStore.ts'] = @'
import mongoose from "mongoose";
import type { SiteDoc, SiteStore } from "./store.ts";

const siteDocSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    draft: { type: mongoose.Schema.Types.Mixed, default: null },
    live: { type: mongoose.Schema.Types.Mixed, default: null },
    // Goes up on every change. Publishing only works if it is still the number that was read.
    rev: { type: Number, default: 0 },
    draftUpdatedAt: { type: Date, default: null },
    draftBy: { type: String, default: null },
    liveUpdatedAt: { type: Date, default: null },
    liveBy: { type: String, default: null },
  },
  { timestamps: true, minimize: false },
);

export const SiteDocModel = mongoose.model("SiteDoc", siteDocSchema);

export async function ensureSiteIndexes(): Promise<void> {
  await SiteDocModel.init();
}

type Raw = {
  key: string;
  draft?: unknown;
  live?: unknown;
  rev?: number;
  draftUpdatedAt?: Date | null;
  liveUpdatedAt?: Date | null;
  liveBy?: string | null;
};

const toDoc = (key: string, d: Raw | null): SiteDoc => ({
  key,
  draft: d?.draft ?? null,
  live: d?.live ?? null,
  rev: d?.rev ?? 0,
  draftUpdatedAt: d?.draftUpdatedAt ?? null,
  liveUpdatedAt: d?.liveUpdatedAt ?? null,
  liveBy: d?.liveBy ?? null,
});

export const mongoSiteStore: SiteStore = {
  async getDoc(key) {
    return toDoc(key, await SiteDocModel.findOne({ key }).lean());
  },
  async setDraft(key, draft, by) {
    const d = await SiteDocModel.findOneAndUpdate(
      { key },
      { $set: { draft, draftUpdatedAt: draft === null ? null : new Date(), draftBy: draft === null ? null : by }, $inc: { rev: 1 } },
      { upsert: true, returnDocument: "after" },
    ).lean();
    return toDoc(key, d);
  },
  async publish(key, rev, live, by) {
    // A doc that was never saved has no row yet (rev 0), so there is nothing to publish.
    const d = await SiteDocModel.findOneAndUpdate(
      { key, rev },
      { $set: { live, draft: null, draftUpdatedAt: null, draftBy: null, liveUpdatedAt: new Date(), liveBy: by }, $inc: { rev: 1 } },
      { returnDocument: "after" },
    ).lean();
    return d ? toDoc(key, d) : null;
  },
};
'@

$files['src\site\kinds.ts'] = @'
// The kinds of site settings that have a draft and a live copy. Later modules (features, components,
// downloads...) are added here, and Publish Center then publishes them together.
export type Pair = { en: string; ur: string };
export type ContentEntry = { key: string; en: string; ur: string };

export type DocKind = {
  id: string;
  // Stored value -> what the API returns.
  toApi(stored: unknown): unknown;
  // New live value from the current live value and the draft.
  promote(live: unknown, draft: unknown): unknown;
  // Text for the "waiting to publish" list, or null when the draft holds nothing.
  pending(draft: unknown): { title: string; meta: string } | null;
};

// MongoDB field names with dots are awkward, and content keys look like "nav.home",
// so content is stored as a list of { key, en, ur } and shown to the screen as a map.
const asList = (v: unknown): ContentEntry[] => (Array.isArray(v) ? (v as ContentEntry[]) : []);
export function contentToMap(v: unknown): Record<string, Pair> {
  const out: Record<string, Pair> = {};
  for (const e of asList(v)) out[e.key] = { en: e.en, ur: e.ur };
  return out;
}
export function mapToContent(m: Record<string, Pair>): ContentEntry[] {
  return Object.entries(m).map(([key, p]) => ({ key, en: p.en, ur: p.ur }));
}

export const contentKind: DocKind = {
  id: "content",
  toApi: contentToMap,
  // Saved text is added on top of what is already live (same as the admin screen did).
  promote: (live, draft) => mapToContent({ ...contentToMap(live), ...contentToMap(draft) }),
  pending(draft) {
    const n = asList(draft).length;
    if (n === 0) return null;
    return { title: n + (n === 1 ? " text change" : " text changes"), meta: "Content Manager - English / Urdu" };
  },
};

export const themeKind: DocKind = {
  id: "theme",
  toApi: (v) => v ?? null,
  promote: (_live, draft) => draft,
  pending: (draft) => (draft ? { title: "Theme settings updated", meta: "Theme Manager - colors, font, logo" } : null),
};

export const KINDS: Record<string, DocKind> = { content: contentKind, theme: themeKind };
export const KIND_IDS = Object.keys(KINDS);
'@

$files['src\site\routes.ts'] = @'
import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { KIND_IDS, KINDS, contentToMap, mapToContent, type Pair } from "./kinds.ts";
import type { SiteDoc, SiteStore } from "./store.ts";

const KEY_PATTERN = "^[a-z0-9][a-z0-9_.-]{0,78}[a-z0-9]$";
const pair = {
  type: "object",
  required: ["en", "ur"],
  additionalProperties: false,
  properties: { en: { type: "string", maxLength: 2000 }, ur: { type: "string", maxLength: 2000 } },
} as const;
// Logo is a data URL made by the admin screen (under 512 KB). Real file upload comes with the Media Library.
const LOGO_PATTERN = "^data:image/(png|jpeg|webp|gif|svg\\+xml);base64,[A-Za-z0-9+/=]+$";
const themeSchema = {
  type: "object",
  required: ["primary", "radius", "font", "mode", "logo"],
  additionalProperties: false,
  properties: {
    primary: { type: "string", pattern: "^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$" },
    radius: { type: "integer", minimum: 0, maximum: 50 },
    font: { type: "string", enum: ["sans", "serif", "mono"] },
    mode: { type: "string", enum: ["light", "dark", "system"] },
    // null first: with type coercion on, null would otherwise turn into an empty string.
    logo: { anyOf: [{ type: "null" }, { type: "string", maxLength: 700_000, pattern: LOGO_PATTERN }] },
  },
} as const;
const scopesBody = {
  type: "object",
  additionalProperties: false,
  properties: { scopes: { type: "array", minItems: 1, uniqueItems: true, items: { type: "string", enum: KIND_IDS } } },
} as const;

// The screen may call these with no body at all. Validation then sees an empty object.
const fillBody = async (req: { body?: unknown }) => {
  req.body ??= {};
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function siteRoutes(app: FastifyInstance, site: SiteStore, guards: Guards): Promise<void> {
  const who = (req: { user: { email: string } | null }) => req.user?.email ?? "unknown";

  // ---- Content Manager: texts in English and Urdu ----
  const contentView = (d: SiteDoc) => ({
    draft: contentToMap(d.draft),
    live: contentToMap(d.live),
    hasDraft: KINDS.content.pending(d.draft) !== null,
    liveUpdatedAt: iso(d.liveUpdatedAt),
  });

  app.get("/content", { preValidation: guards.signedIn }, async () => contentView(await site.getDoc("content")));

  // Saves the changed texts as the draft (replaces the old draft). An empty list discards the draft.
  app.put<{ Body: { entries: Record<string, Pair> } }>(
    "/content/draft",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["entries"],
          additionalProperties: false,
          properties: {
            entries: { type: "object", maxProperties: 500, additionalProperties: false, patternProperties: { [KEY_PATTERN]: pair } },
          },
        },
      },
    },
    async (req) => {
      const list = mapToContent(req.body.entries);
      return contentView(await site.setDraft("content", list.length ? list : null, who(req)));
    },
  );

  app.delete("/content/draft", { preValidation: guards.editor }, async (req) => contentView(await site.setDraft("content", null, who(req))));

  // ---- Theme Manager: colors, font, logo ----
  const themeView = (d: SiteDoc) => ({ draft: d.draft ?? null, live: d.live ?? null, hasDraft: d.draft !== null, liveUpdatedAt: iso(d.liveUpdatedAt) });

  app.get("/theme", { preValidation: guards.signedIn }, async () => themeView(await site.getDoc("theme")));

  app.put<{ Body: Record<string, unknown> }>(
    "/theme/draft",
    { preValidation: guards.editor, schema: { body: themeSchema } },
    async (req) => themeView(await site.setDraft("theme", req.body, who(req))),
  );

  app.delete("/theme/draft", { preValidation: guards.editor }, async (req) => themeView(await site.setDraft("theme", null, who(req))));

  // ---- Publish: draft -> live for every kind above ----
  async function waiting() {
    const items: { id: string; title: string; meta: string }[] = [];
    for (const id of KIND_IDS) {
      const p = KINDS[id].pending((await site.getDoc(id)).draft);
      if (p) items.push({ id, ...p });
    }
    return items;
  }

  app.get("/publish/pending", { preValidation: guards.signedIn }, async () => {
    const items = await waiting();
    return { items, count: items.length };
  });

  // Owner and Editor can publish. Body is optional: { scopes: ["content"] } publishes only those.
  app.post<{ Body?: { scopes?: string[] } }>(
    "/publish",
    { preValidation: [guards.editor, fillBody], schema: { body: scopesBody } },
    async (req, reply) => {
      const wanted = req.body?.scopes;
      const todo = (await waiting()).map((p) => p.id).filter((id) => !wanted || wanted.includes(id));
      if (todo.length === 0) return reply.status(409).send({ error: "Nothing to publish." });
      const published: string[] = [];
      for (const id of todo) {
        const doc = await site.getDoc(id);
        const done = await site.publish(id, doc.rev, KINDS[id].promote(doc.live, doc.draft), who(req));
        if (!done) {
          return reply.status(409).send({ error: "This was changed while publishing. Check the drafts and publish again.", published });
        }
        published.push(id);
      }
      return { published };
    },
  );

  // Throws away drafts (all, or only the given scopes).
  app.post<{ Body?: { scopes?: string[] } }>(
    "/publish/discard",
    { preValidation: [guards.editor, fillBody], schema: { body: scopesBody } },
    async (req) => {
      const wanted = req.body?.scopes;
      const discarded: string[] = [];
      for (const p of await waiting()) {
        if (wanted && !wanted.includes(p.id)) continue;
        await site.setDraft(p.id, null, who(req));
        discarded.push(p.id);
      }
      return { discarded };
    },
  );
}
'@

$files['src\http\guard.ts'] = @'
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
'@

$files['src\admin\routes.ts'] = @'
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
'@

$files['src\auth\routes.ts'] = @'
import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { hashPassword, verifyPassword } from "./password.ts";
import { bearer, currentUser, sha } from "./session.ts";
import type { AuthStore, UserRecord } from "./store.ts";

export { currentUser };

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TAB_MS = 12 * 60 * 60 * 1000;

const publicUser = (u: UserRecord) => ({ name: u.name, email: u.email, role: u.role });
const newPassword = { type: "string", minLength: 10, maxLength: 200 } as const;

export async function authRoutes(app: FastifyInstance, store: AuthStore, guards: Guards): Promise<void> {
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
      // An invited user has no password yet (empty hash), so the dummy is checked instead.
      const good = await verifyPassword(req.body.password, user?.passwordHash || dummy);
      if (!user || !good || !user.active) return reply.status(401).send({ error: "Wrong email or password." });
      const token = randomBytes(32).toString("base64url");
      await store.createSession(sha(token), user.id, new Date(Date.now() + (req.body.keep ? KEEP_MS : TAB_MS)));
      await store.touchLogin(user.id);
      return { token, user: publicUser(user) };
    },
  );

  app.get("/auth/me", { preValidation: guards.signedIn }, async (req) => ({ user: publicUser(req.user as UserRecord) }));

  app.post("/auth/logout", async (req, reply) => {
    const token = bearer(req);
    if (token) await store.deleteSession(sha(token));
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
      await store.deleteSessionsForUser(user.id, sha(bearer(req)));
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
'@

$files['src\shops\routes.ts'] = @'
import type { FastifyInstance } from "fastify";
import type { Guards } from "../http/guard.ts";
import { pageMeta, pageQuerySchema } from "../http/page.ts";
import { checkSubFormat, cleanCity, ICON_MAX_CHARS, ICON_PATTERN, normalizeSub } from "./rules.ts";
import { DuplicateSubError, type ShopListQuery, type ShopPatch, type ShopRecord, type ShopStatus, type ShopStore } from "./store.ts";

const STATUSES = ["live", "pending", "paused"];
const SORTS = ["name", "-name", "sub", "-sub", "city", "-city", "createdAt", "-createdAt"];
const idParams = { type: "object", required: ["id"], properties: { id: { type: "string", pattern: "^[a-f0-9]{24}$" } } } as const;
// null comes first: with type coercion on, null would otherwise turn into an empty string.
const nullableIcon = { anyOf: [{ type: "null" }, { type: "string", maxLength: ICON_MAX_CHARS, pattern: ICON_PATTERN }] } as const;
const nullableId = { anyOf: [{ type: "null" }, { type: "string", minLength: 1, maxLength: 64 }] } as const;

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Subdomain Manager screen uses (id, name, city, sub, status, created, icon).
function view(s: ShopRecord) {
  return {
    id: s.id,
    name: s.name,
    city: s.city || "-",
    sub: s.sub,
    status: s.status,
    created: day(s.createdAt),
    createdAt: s.createdAt ? s.createdAt.toISOString() : null,
    datasetId: s.datasetId,
    ...(s.icon ? { icon: s.icon } : {}),
  };
}

export async function shopRoutes(app: FastifyInstance, shops: ShopStore, guards: Guards): Promise<void> {
  app.get<{ Querystring: { page: number; limit: number; sort: string; search?: string; status?: ShopStatus } }>(
    "/shops",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          additionalProperties: false,
          properties: {
            ...pageQuerySchema,
            sort: { type: "string", enum: SORTS, default: "-createdAt" },
            search: { type: "string", maxLength: 100 },
            status: { type: "string", enum: STATUSES },
          },
        },
      },
    },
    async (req) => {
      const q: ShopListQuery = { ...req.query, search: req.query.search?.trim() || undefined };
      const [{ items, total }, byStatus] = await Promise.all([shops.listShops(q), shops.countByStatus()]);
      // counts are for all shops (not only this page or filter): they feed the numbers at the top of the screen.
      const counts = { total: byStatus.live + byStatus.pending + byStatus.paused, ...byStatus };
      return { items: items.map(view), ...pageMeta(q.page, q.limit, total), counts };
    },
  );

  // Live check while typing a subdomain. exceptId = the shop being edited.
  app.get<{ Querystring: { sub: string; exceptId?: string } }>(
    "/shops/check-sub",
    {
      preValidation: guards.signedIn,
      schema: {
        querystring: {
          type: "object",
          required: ["sub"],
          additionalProperties: false,
          properties: { sub: { type: "string", maxLength: 100 }, exceptId: { type: "string", pattern: "^[a-f0-9]{24}$" } },
        },
      },
    },
    async (req) => {
      const sub = normalizeSub(req.query.sub);
      const bad = checkSubFormat(sub);
      if (bad) return { ok: false, error: bad };
      const hit = await shops.findShopBySub(sub);
      if (hit && hit.id !== req.query.exceptId) return { ok: false, error: "This subdomain is already taken." };
      return { ok: true, error: "" };
    },
  );

  app.get<{ Params: { id: string } }>("/shops/:id", { preValidation: guards.signedIn, schema: { params: idParams } }, async (req, reply) => {
    const shop = await shops.findShop(req.params.id);
    if (!shop) return reply.status(404).send({ error: "Shop not found." });
    return { shop: view(shop) };
  });

  // New shops start as "pending". Owner and Editor can add, change and remove shops.
  app.post<{ Body: { name: string; city?: string; sub: string; icon?: string | null } }>(
    "/shops",
    {
      preValidation: guards.editor,
      schema: {
        body: {
          type: "object",
          required: ["name", "sub"],
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            city: { type: "string", maxLength: 60 },
            sub: { type: "string", minLength: 1, maxLength: 100 },
            icon: nullableIcon,
          },
        },
      },
    },
    async (req, reply) => {
      const name = req.body.name.trim();
      if (name.length < 2) return reply.status(400).send({ error: "Enter the shop name." });
      const sub = normalizeSub(req.body.sub);
      const bad = checkSubFormat(sub);
      if (bad) return reply.status(400).send({ error: bad });
      try {
        const shop = await shops.createShop({ name, city: cleanCity(req.body.city ?? ""), sub, icon: req.body.icon ?? null });
        return reply.status(201).send({ shop: view(shop) });
      } catch (err) {
        if (err instanceof DuplicateSubError) return reply.status(409).send({ error: err.message });
        throw err;
      }
    },
  );

  app.patch<{ Params: { id: string }; Body: { name?: string; city?: string; sub?: string; status?: ShopStatus; icon?: string | null; datasetId?: string | null } }>(
    "/shops/:id",
    {
      preValidation: guards.editor,
      schema: {
        params: idParams,
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            name: { type: "string", minLength: 1, maxLength: 80 },
            city: { type: "string", maxLength: 60 },
            sub: { type: "string", minLength: 1, maxLength: 100 },
            status: { type: "string", enum: STATUSES },
            icon: nullableIcon,
            datasetId: nullableId,
          },
        },
      },
    },
    async (req, reply) => {
      const patch: ShopPatch = {};
      const b = req.body;
      if (b.name !== undefined) {
        patch.name = b.name.trim();
        if (patch.name.length < 2) return reply.status(400).send({ error: "Enter the shop name." });
      }
      if (b.city !== undefined) patch.city = cleanCity(b.city);
      if (b.sub !== undefined) {
        patch.sub = normalizeSub(b.sub);
        const bad = checkSubFormat(patch.sub);
        if (bad) return reply.status(400).send({ error: bad });
      }
      if (b.status !== undefined) patch.status = b.status;
      if (b.icon !== undefined) patch.icon = b.icon;
      if (b.datasetId !== undefined) patch.datasetId = b.datasetId;
      try {
        const shop = await shops.updateShop(req.params.id, patch);
        if (!shop) return reply.status(404).send({ error: "Shop not found." });
        return { shop: view(shop) };
      } catch (err) {
        if (err instanceof DuplicateSubError) return reply.status(409).send({ error: err.message });
        throw err;
      }
    },
  );

  app.delete<{ Params: { id: string } }>("/shops/:id", { preValidation: guards.editor, schema: { params: idParams } }, async (req, reply) => {
    if (!(await shops.deleteShop(req.params.id))) return reply.status(404).send({ error: "Shop not found." });
    return reply.status(204).send();
  });
}
'@

$files['src\app.ts'] = @'
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyError } from "fastify";
import { adminRoutes } from "./admin/routes.ts";
import { authRoutes } from "./auth/routes.ts";
import type { AdminStore, AuthStore } from "./auth/store.ts";
import type { Config } from "./config.ts";
import { siteRoutes } from "./site/routes.ts";
import type { SiteStore } from "./site/store.ts";
import { shopRoutes } from "./shops/routes.ts";
import type { ShopStore } from "./shops/store.ts";
import { registerGuards } from "./http/guard.ts";

type Deps = { ping: () => Promise<boolean>; store?: AuthStore; admin?: AdminStore; shops?: ShopStore; site?: SiteStore };

export async function buildApp(config: Pick<Config, "corsOrigins" | "logLevel">, deps: Deps) {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 2 * 1024 * 1024,
    // Unknown fields are refused (400) instead of being silently dropped, so typos are noticed.
    ajv: { customOptions: { removeAdditional: false } },
  });

  await app.register(helmet);
  await app.register(cors, { origin: config.corsOrigins, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] });
  await app.register(rateLimit, { max: 200, timeWindow: "1 minute" });

  // One place for all errors. Details of server errors go to the log, not to the visitor.
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, "request failed");
    reply.status(status).send({ error: status >= 500 ? "Something went wrong." : err.message });
  });
  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: "Not found." });
  });

  if (deps.store) {
    const guards = registerGuards(app, deps.store);
    await authRoutes(app, deps.store, guards);
    if (deps.admin) await adminRoutes(app, deps.store, deps.admin, guards);
    if (deps.shops) await shopRoutes(app, deps.shops, guards);
    if (deps.site) await siteRoutes(app, deps.site, guards);
  }

  app.get("/health", async (_req, reply) => {
    const db = await deps.ping();
    return reply.status(db ? 200 : 503).send({ ok: db, db: db ? "connected" : "down" });
  });

  return app;
}
'@

$files['src\server.ts'] = @'
import { buildApp } from "./app.ts";
import { ensureIndexes, mongoStore } from "./auth/mongoStore.ts";
import { loadConfig } from "./config.ts";
import { ensureSiteIndexes, mongoSiteStore } from "./site/mongoStore.ts";
import { ensureShopIndexes, mongoShopStore } from "./shops/mongoStore.ts";
import { closeDb, connectDb, pingDb } from "./db.ts";

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp(config, { ping: pingDb, store: mongoStore, admin: mongoStore, shops: mongoShopStore, site: mongoSiteStore });

  try {
    await connectDb(config);
  } catch (err) {
    // Only the message: the connection string (with password) is never printed.
    throw new Error("Could not connect to MongoDB Atlas: " + (err instanceof Error ? err.message : "unknown error"));
  }
  await ensureIndexes();
  await ensureShopIndexes();
  await ensureSiteIndexes();
  app.log.info("MongoDB connected");

  const stop = async () => {
    await app.close();
    await closeDb();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  await app.listen({ port: config.port, host: config.host });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
'@

$files['tests\helpers\siteMemory.mjs'] = @'
// In-memory version of the site store, same behaviour as mongoSiteStore.
export function memorySite() {
  const docs = new Map();
  const get = (key) => docs.get(key) ?? { key, draft: null, live: null, rev: 0, draftUpdatedAt: null, liveUpdatedAt: null, liveBy: null };
  return {
    docs,
    store: {
      getDoc: async (key) => ({ ...get(key) }),
      setDraft: async (key, draft) => {
        const d = get(key);
        const next = { ...d, draft, draftUpdatedAt: draft === null ? null : new Date(), rev: d.rev + 1 };
        docs.set(key, next);
        return { ...next };
      },
      publish: async (key, rev, live, by) => {
        const d = docs.get(key);
        if (!d || d.rev !== rev) return null;
        const next = { ...d, live, draft: null, draftUpdatedAt: null, liveUpdatedAt: new Date(), liveBy: by, rev: d.rev + 1 };
        docs.set(key, next);
        return { ...next };
      },
    },
  };
}
'@

$files['tests\site.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";

const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };
const PNG = "data:image/png;base64,iVBORw0KGgo=";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const site = memorySite();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, site: site.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, site, call, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("site: sign-in needed; Viewer reads only", async () => {
  const { app, call, viewer, editor } = await setup();
  for (const url of ["/content", "/theme", "/publish/pending"]) assert.equal((await call("GET", url)).statusCode, 401);
  for (const url of ["/content", "/theme", "/publish/pending"]) assert.equal((await call("GET", url, viewer)).statusCode, 200);
  assert.equal((await call("PUT", "/content/draft", viewer, { entries: {} })).statusCode, 403);
  assert.equal((await call("PUT", "/theme/draft", viewer, THEME)).statusCode, 403);
  assert.equal((await call("POST", "/publish", viewer)).statusCode, 403);
  assert.equal((await call("POST", "/publish/discard", viewer)).statusCode, 403);
  assert.equal((await call("PUT", "/theme/draft", editor, THEME)).statusCode, 200);
  await app.close();
});

test("content: save draft, keys with dots, publish merges onto live, discard", async () => {
  const { app, call, editor, viewer } = await setup();
  const empty = (await call("GET", "/content", viewer)).json();
  assert.deepEqual(empty, { draft: {}, live: {}, hasDraft: false, liveUpdatedAt: null });
  const put = await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Home", ur: "\u06c1\u0648\u0645" }, "footer.help": { en: "Need help?", ur: "" } } });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json().draft["nav.home"].ur, "\u06c1\u0648\u0645");
  assert.equal(put.json().hasDraft, true);
  assert.deepEqual((await call("GET", "/publish/pending", viewer)).json(), { items: [{ id: "content", title: "2 text changes", meta: "Content Manager - English / Urdu" }], count: 1 });
  assert.equal((await call("POST", "/publish", editor)).json().published[0], "content");
  let c = (await call("GET", "/content", viewer)).json();
  assert.equal(c.live["nav.home"].en, "Home");
  assert.equal(c.hasDraft, false);
  assert.ok(c.liveUpdatedAt);
  await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Start", ur: "x" }, "home.cta": { en: "Shop now", ur: "y" } } });
  await call("POST", "/publish", editor, { scopes: ["content"] });
  c = (await call("GET", "/content", viewer)).json();
  assert.deepEqual(Object.keys(c.live).sort(), ["footer.help", "home.cta", "nav.home"], "earlier live texts are kept");
  assert.equal(c.live["nav.home"].en, "Start");
  await call("PUT", "/content/draft", editor, { entries: { "home.cta": { en: "Buy", ur: "z" } } });
  assert.equal((await call("DELETE", "/content/draft", editor)).json().hasDraft, false);
  assert.equal((await call("GET", "/content", viewer)).json().live["home.cta"].en, "Shop now", "discard leaves live alone");
  assert.equal((await call("PUT", "/content/draft", editor, { entries: {} })).json().hasDraft, false, "empty list = no draft");
  await app.close();
});

test("sign-in is checked before the body: bad body without sign-in is 401", async () => {
  const { app, call } = await setup();
  assert.equal((await call("PUT", "/content/draft", {}, { nonsense: 1 })).statusCode, 401);
  assert.equal((await call("PUT", "/theme/draft", {}, {})).statusCode, 401);
  assert.equal((await call("POST", "/publish", {}, { scopes: ["nope"] })).statusCode, 401);
  await app.close();
});

test("content: bad input is refused", async () => {
  const { app, call, editor } = await setup();
  const put = (entries) => call("PUT", "/content/draft", editor, { entries });
  assert.equal((await put({ "Bad Key": { en: "a", ur: "b" } })).statusCode, 400);
  assert.equal((await put({ "$set": { en: "a", ur: "b" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "a" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "a", ur: "b", x: 1 } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "x".repeat(2001), ur: "" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: { x: 1 }, ur: "" } })).statusCode, 400);
  const many = Object.fromEntries(Array.from({ length: 501 }, (_, i) => ["k.n" + i, { en: "a", ur: "b" }]));
  assert.equal((await put(many)).statusCode, 400);
  assert.equal((await call("PUT", "/content/draft", editor, {})).statusCode, 400);
  await app.close();
});

test("theme: save draft, logo on/off, validation, publish, discard", async () => {
  const { app, call, editor, viewer } = await setup();
  assert.deepEqual((await call("GET", "/theme", viewer)).json(), { draft: null, live: null, hasDraft: false, liveUpdatedAt: null });
  const put = (b) => call("PUT", "/theme/draft", editor, b);
  assert.deepEqual((await put({ ...THEME, primary: "#2196F3", logo: PNG })).json().draft, { ...THEME, primary: "#2196F3", logo: PNG });
  assert.equal((await put(THEME)).json().draft.logo, null, "logo can be removed");
  assert.equal((await put({ ...THEME, primary: "red" })).statusCode, 400);
  assert.equal((await put({ ...THEME, radius: 99 })).statusCode, 400);
  assert.equal((await put({ ...THEME, radius: 1.5 })).statusCode, 400);
  assert.equal((await put({ ...THEME, font: "comic" })).statusCode, 400);
  assert.equal((await put({ ...THEME, mode: "auto" })).statusCode, 400);
  assert.equal((await put({ ...THEME, logo: "javascript:alert(1)" })).statusCode, 400);
  assert.equal((await put({ ...THEME, logo: "data:text/html;base64,AAAA" })).statusCode, 400);
  assert.equal((await put({ ...THEME, extra: 1 })).statusCode, 400);
  assert.equal((await put({ primary: "#fff" })).statusCode, 400);
  assert.equal((await put(THEME)).statusCode, 200);
  assert.equal((await call("POST", "/publish", editor, { scopes: ["theme"] })).statusCode, 200);
  const t = (await call("GET", "/theme", viewer)).json();
  assert.deepEqual(t.live, THEME);
  assert.equal(t.draft, null);
  await put({ ...THEME, mode: "dark" });
  assert.equal((await call("DELETE", "/theme/draft", editor)).json().hasDraft, false);
  assert.deepEqual((await call("GET", "/theme", viewer)).json().live, THEME);
  await app.close();
});

test("publish: nothing waiting, chosen scopes only, discard, conflict, bad scope", async () => {
  const { app, site, call, editor, viewer } = await setup();
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409);
  await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "A", ur: "B" } } });
  await call("PUT", "/theme/draft", editor, THEME);
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 2);
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["theme"] })).json(), { published: ["theme"] });
  assert.equal((await call("GET", "/publish/pending", viewer)).json().items[0].id, "content");
  assert.equal((await call("POST", "/publish", editor, { scopes: ["theme"] })).statusCode, 409, "already published");
  assert.equal((await call("POST", "/publish", editor, { scopes: ["nope"] })).statusCode, 400);
  assert.equal((await call("POST", "/publish", editor, { scopes: [] })).statusCode, 400);
  assert.equal((await call("POST", "/publish", editor, { other: 1 })).statusCode, 400);
  assert.deepEqual((await call("POST", "/publish/discard", editor)).json(), { discarded: ["content"] });
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 0);
  // Someone saves a draft between reading and publishing: publish must not overwrite it.
  await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "1", ur: "1" } } });
  const real = site.store.getDoc;
  site.store.getDoc = async (k) => {
    const d = await real(k);
    if (k === "content") await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "2", ur: "2" } } });
    return d;
  };
  const r = await call("POST", "/publish", editor, { scopes: ["content"] });
  assert.equal(r.statusCode, 409);
  assert.deepEqual(r.json().published, []);
  site.store.getDoc = real;
  assert.equal((await call("GET", "/content", viewer)).json().draft["a.b"].en, "2", "the newer draft is kept");
  await app.close();
});
'@

$files['tests\db-site.test.mjs'] = @'
// Real database test for content, theme and publish. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and deletes it at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { ensureSiteIndexes, mongoSiteStore, SiteDocModel } from "../src/site/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };
let app;
let h;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureSiteIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: pingDb, store: mongoStore, admin: mongoStore, site: mongoSiteStore });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  await app.close();
  await mongoose.connection.dropDatabase();
  await closeDb();
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

test("database site: content with dotted keys and Urdu survives a round trip and publishes", { skip }, async () => {
  assert.ok(Object.keys(await SiteDocModel.collection.indexInformation()).includes("key_1"));
  const entries = { "nav.home": { en: "Home", ur: "\u06c1\u0648\u0645" }, "billing.udhaar": { en: "Udhaar", ur: "\u0627\u062f\u06be\u0627\u0631" }, "footer.help": { en: "Need help?", ur: "" } };
  assert.deepEqual((await call("PUT", "/content/draft", h, { entries })).json().draft, entries);
  assert.deepEqual((await call("GET", "/content", h)).json().draft, entries);
  const raw = await SiteDocModel.collection.findOne({ key: "content" });
  assert.ok(Array.isArray(raw.draft), "stored as a list, not as dotted field names");
  assert.deepEqual((await call("POST", "/publish", h)).json(), { published: ["content"] });
  const c = (await call("GET", "/content", h)).json();
  assert.deepEqual(c.live, entries);
  assert.equal(c.hasDraft, false);
  await call("PUT", "/content/draft", h, { entries: { "nav.home": { en: "Start", ur: "\u0634\u0631\u0648\u0639" } } });
  await call("POST", "/publish", h, { scopes: ["content"] });
  const merged = (await call("GET", "/content", h)).json().live;
  assert.equal(merged["nav.home"].en, "Start");
  assert.equal(merged["billing.udhaar"].ur, "\u0627\u062f\u06be\u0627\u0631");
});

test("database site: theme draft / publish / discard, rev guard", { skip }, async () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  assert.deepEqual((await call("PUT", "/theme/draft", h, { ...THEME, logo: PNG })).json().draft.logo, PNG);
  assert.equal((await call("PUT", "/theme/draft", h, THEME)).json().draft.logo, null);
  assert.deepEqual((await call("GET", "/publish/pending", h)).json().items, [{ id: "theme", title: "Theme settings updated", meta: "Theme Manager - colors, font, logo" }]);
  assert.deepEqual((await call("POST", "/publish", h)).json(), { published: ["theme"] });
  assert.deepEqual((await call("GET", "/theme", h)).json().live, THEME);
  await call("PUT", "/theme/draft", h, { ...THEME, mode: "dark" });
  assert.deepEqual((await call("POST", "/publish/discard", h)).json(), { discarded: ["theme"] });
  assert.equal((await call("GET", "/theme", h)).json().draft, null);
  const doc = await mongoSiteStore.getDoc("theme");
  assert.equal(await mongoSiteStore.publish("theme", doc.rev - 1, THEME, "x"), null, "old rev cannot publish");
  assert.equal((await call("POST", "/publish", h)).statusCode, 409, "nothing waiting");
});
'@

$files['tests\shops.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const sh = memoryShops([
    { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", status: "live" },
    { name: "Noor General Store", city: "Islamabad", sub: "noor-general", status: "live" },
    { name: "City Pharmacy", city: "Karachi", sub: "city-pharmacy", status: "pending" },
    { name: "Al-Madina Mart", city: "", sub: "al-madina-mart", status: "paused" },
  ]);
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, shops: sh.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, sh, call, owner: as("a".repeat(24)), editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("shops: sign-in needed; Viewer reads only", async () => {
  const { app, call, viewer, editor } = await setup();
  assert.equal((await call("GET", "/shops")).statusCode, 401);
  assert.equal((await call("GET", "/shops", viewer)).statusCode, 200);
  assert.equal((await call("POST", "/shops", {}, { nonsense: 1 })).statusCode, 401, "401 before 400");
  assert.equal((await call("POST", "/shops", viewer, { name: "New Shop", sub: "new-shop" })).statusCode, 403);
  assert.equal((await call("PATCH", "/shops/" + "d".repeat(24), viewer, { status: "live" })).statusCode, 403);
  assert.equal((await call("DELETE", "/shops/" + "d".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("POST", "/shops", editor, { name: "New Shop", sub: "new-shop" })).statusCode, 201);
  await app.close();
});

test("shops list: counts, pages, search, filter, sort, bad input", async () => {
  const { app, call, viewer } = await setup();
  const all = (await call("GET", "/shops?sort=name", viewer)).json();
  assert.equal(all.total, 4);
  assert.deepEqual(all.counts, { total: 4, live: 2, pending: 1, paused: 1 });
  assert.equal(all.items[0].name, "Al-Madina Mart");
  assert.equal(all.items[0].city, "-", "empty city shows as -");
  assert.match(all.items[0].created, /^\d{2} \w{3} \d{4}$/);
  const live = (await call("GET", "/shops?status=live", viewer)).json();
  assert.equal(live.total, 2);
  assert.equal(live.counts.total, 4, "counts ignore the filter");
  assert.equal((await call("GET", "/shops?search=karachi", viewer)).json().total, 1);
  const p = (await call("GET", "/shops?limit=3&page=2&sort=sub", viewer)).json();
  assert.equal(p.items.length, 1);
  assert.equal(p.pages, 2);
  assert.equal((await call("GET", "/shops?limit=101", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/shops?sort=icon", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/shops?status=gone", viewer)).statusCode, 400);
  await app.close();
});

test("shop create: rules, reserved names, duplicates, icon check", async () => {
  const { app, call, editor } = await setup();
  const post = (b) => call("POST", "/shops", editor, b);
  const ok = await post({ name: "  Khan Mobile  ", city: "Peshawar", sub: " Khan-Mobile ", icon: PNG });
  assert.equal(ok.statusCode, 201);
  const s = ok.json().shop;
  assert.equal(s.status, "pending");
  assert.equal(s.sub, "khan-mobile");
  assert.equal(s.name, "Khan Mobile");
  assert.equal(s.icon, PNG);
  assert.equal((await post({ name: "Other", sub: "khan-mobile" })).statusCode, 409);
  assert.equal((await post({ name: "Other", sub: "ab" })).json().error, "Subdomain must be at least 3 characters.");
  assert.equal((await post({ name: "Other", sub: "-bad-" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "Has Space" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "admin" })).json().error, "This name is reserved. Choose another.");
  assert.equal((await post({ name: "x", sub: "fine-sub" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", icon: "javascript:alert(1)" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", icon: "data:image/svg+xml;base64,AAAA" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", extra: 1 })).statusCode, 400);
  const dash = await post({ name: "Dash City", sub: "dash-city", city: "-" });
  assert.equal(dash.json().shop.city, "-");
  await app.close();
});

test("shop update: status, rename, icon on/off, dataset, duplicate sub, 404", async () => {
  const { app, call, editor, sh } = await setup();
  const id = [...sh.shops.values()].find((x) => x.sub === "city-pharmacy").id;
  const patch = (b, i = id) => call("PATCH", "/shops/" + i, editor, b);
  assert.equal((await patch({ status: "live" })).json().shop.status, "live");
  assert.equal((await patch({ name: "City Pharmacy 2", city: "Lahore", sub: "city-pharmacy-2" })).json().shop.sub, "city-pharmacy-2");
  assert.equal((await patch({ icon: PNG })).json().shop.icon, PNG);
  assert.equal((await patch({ icon: null })).json().shop.icon, undefined, "icon removed");
  assert.equal((await patch({ datasetId: "ds1" })).json().shop.datasetId, "ds1");
  assert.equal((await patch({ datasetId: null })).json().shop.datasetId, null);
  assert.equal((await patch({ sub: "ali-traders" })).statusCode, 409);
  assert.equal((await patch({ sub: "city-pharmacy-2" })).statusCode, 200, "keeping its own sub is fine");
  assert.equal((await patch({ status: "gone" })).statusCode, 400);
  assert.equal((await patch({})).statusCode, 400);
  assert.equal((await patch({ name: " " })).statusCode, 400);
  assert.equal((await patch({ name: "Ghost" }, "9".repeat(24))).statusCode, 404);
  assert.equal((await patch({ name: "Ghost" }, "bad-id")).statusCode, 400);
  await app.close();
});

test("shop check-sub, get one, delete", async () => {
  const { app, call, editor, viewer, sh } = await setup();
  const q = (qs) => call("GET", "/shops/check-sub?" + qs, viewer).then((r) => r.json());
  assert.deepEqual(await q("sub=brand-new"), { ok: true, error: "" });
  assert.equal((await q("sub=ali-traders")).ok, false);
  assert.equal((await q("sub=ALI-TRADERS")).error, "This subdomain is already taken.");
  assert.equal((await q("sub=www")).ok, false);
  const id = [...sh.shops.values()].find((x) => x.sub === "ali-traders").id;
  assert.equal((await q("sub=ali-traders&exceptId=" + id)).ok, true, "own subdomain is fine while editing");
  assert.equal((await call("GET", "/shops/" + id, viewer)).json().shop.name, "Ali Traders");
  assert.equal((await call("GET", "/shops/" + "9".repeat(24), viewer)).statusCode, 404);
  assert.equal((await call("DELETE", "/shops/" + id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/shops/" + id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/shops", viewer)).json().counts.total, 3);
  await app.close();
});
'@

$files['PROGRESS.md'] = @'
# SaleProof API - progress report

Updated by each change script. Status is only marked Done after tests passed.

| # | Module | Status | Change |
|---|--------|--------|--------|
| 0 | Health, config, MongoDB connection, security headers, CORS, rate limit, error handler | Done (before) | - |
| 0 | Login, /auth/me, logout, hashed passwords, expiring sessions | Done (before) | - |
| 1 | Auth hardening: route guards (signed in / editor / owner), change password, one-time invite and reset links, last login | Done | change33 |
| 1 | Admin Users API: list (page, search, filter, sort), invite, edit role / block, delete, new link | Done | change33 |
| 1 | Page Access API (which pages Editor / Viewer cannot open) | Done | change33 |
| 2 | Shops and Subdomains API: list (page, search, status filter, sort, counts), add, edit, go live / pause, icon, delete, live subdomain check | Done | change34 |
| 3 | Content Manager and Theme API: save draft, discard, publish to live, waiting-to-publish list (draft / live store reused by later modules) | Done | change35 |
| 4 | Data Manager (datasets, assignment to shops) | Todo | |
| 5 | Media Library and Downloads (file upload) | Todo | |
| 6 | Ads Manager, Feature Toggles, Integrations | Todo | |
| 7 | Publish Center history (versions, rollback), Backup / Restore, Overview numbers | Todo | |
| 8 | Public read API for saleproof-client | Todo | |
| 9 | Forgot-password by email (needs the email service from Integrations) | Todo | |

Known limits right now
- Publishing works now for Content and Theme. Other modules (features, components, downloads, data sets) join the same publish list when their module is built. Versions and rollback come in module 7.
- Content keys are checked for format only, not against a fixed list. The list of texts stays in the admin screen.
- Theme logo is a data URL under 512 KB. Real file upload arrives with module 5.
- Shops keep a datasetId (which data set a shop shows). It is not checked against real data sets until module 4.
- Shop icons are small PNG data URLs (as the admin screen makes them). Real file upload arrives with module 5.
- The admin screens still read and write the browser (localStorage). They are connected to the API one module at a time, in later changes.
- "Forgot password" cannot send email yet (module 9). An Owner can create a link in Admin Users instead.
- Two Owners changing each other at the exact same moment could still leave no Owner. Recovery: npm run create-owner.

Tests: npm run check (typecheck + unit tests, no database needed). npm run test:db (real database, temporary database that is deleted).
'@

# ---- back up, then write ----
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$bak = Join-Path $api ('_backup\change35-' + $stamp)
$saved = @()
$created = @()
foreach ($rel in @($files.Keys)) {
    $full = Join-Path $api $rel
    if (Test-Path -LiteralPath $full) {
        $to = Join-Path $bak $rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $to) | Out-Null
        Copy-Item -LiteralPath $full -Destination $to
        $saved += $rel
    } else { $created += $rel }
}
function Restore-All {
    foreach ($rel in $saved) { Copy-Item -LiteralPath (Join-Path $bak $rel) -Destination (Join-Path $api $rel) -Force }
    foreach ($rel in $created) { Remove-Item -LiteralPath (Join-Path $api $rel) -Force -ErrorAction SilentlyContinue }
}

foreach ($rel in $files.Keys) {
    $full = Join-Path $api $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $full) | Out-Null
    [IO.File]::WriteAllText($full, $files[$rel].Replace("`r`n", "`n") + "`n", $utf8)
    Write-Host "Wrote $rel" -ForegroundColor Green
}
# ---- check ----
$start = (Get-Location).Path
Set-Location -LiteralPath $api
try {
    & npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "typecheck failed" }
    & npm test
    if ($LASTEXITCODE -ne 0) { throw "tests failed" }
} catch {
    Set-Location -LiteralPath $start
    Restore-All
    Write-Host ($_.Exception.Message + ". Old files were put back. Send me the output above.") -ForegroundColor Red
    exit 1
}

# ---- optional: real database test (temporary database, deleted at the end) ----
Write-Host "`nUnit tests passed." -ForegroundColor Green
if (Test-Path -LiteralPath (Join-Path $api '.env')) {
    $ans = Read-Host "Run the real database test now? It makes a temporary database on Atlas and deletes it after. Your data is not touched. (y/N)"
    if ($ans -match '^(y|yes)$') {
        $env:RUN_DB_TEST = '1'
        try { & npm run test:db } finally { Remove-Item Env:RUN_DB_TEST -ErrorAction SilentlyContinue }
        if ($LASTEXITCODE -ne 0) { Write-Host "Database test failed. Send me the output above." -ForegroundColor Red }
        else { Write-Host "Database test passed." -ForegroundColor Green }
    }
}
Set-Location -LiteralPath $start

Write-Host "`nDone. Restart the API (Ctrl+C, then npm run dev in saleproof-api). New endpoints:" -ForegroundColor Cyan
Write-Host "  GET /content   PUT/DELETE /content/draft   GET /theme   PUT/DELETE /theme/draft"
Write-Host "  GET /publish/pending   POST /publish   POST /publish/discard"
Write-Host "Progress report: Backend\saleproof-api\PROGRESS.md" -ForegroundColor Cyan