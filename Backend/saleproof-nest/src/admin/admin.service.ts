import { randomBytes } from "node:crypto";
import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { sha } from "../auth/session";
import {
  DuplicateEmailError,
  statusOf,
  type AdminStore,
  type AuthStore,
  type Permissions,
  type Role,
  type UserListQuery,
  type UserRecord,
  type UserStatus,
} from "../auth/store";
import { AUTH_STORE } from "../auth/tokens";

const INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_MS = 60 * 60 * 1000;

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "-");

// Same shape the Admin Users screen already uses (id, name, email, role, status, last).
export function userView(u: UserRecord) {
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

@Injectable()
export class AdminService {
  // mongoStore does both jobs (login data and admin data). Tests pass a memory store with both.
  constructor(@Inject(AUTH_STORE) private readonly store: AuthStore & AdminStore) {}

  async list(q: UserListQuery) {
    const { items, total } = await this.store.listUsers(q);
    return { items: items.map(userView), page: q.page, limit: q.limit, total, pages: Math.max(1, Math.ceil(total / q.limit)) };
  }

  // Counts for the stat cards, so the screen does not need every user to add them up.
  async summary() {
    const base = { page: 1, limit: 1, sort: "name" };
    const count = async (extra: Partial<UserListQuery>) => (await this.store.listUsers({ ...base, ...extra })).total;
    const statuses: UserStatus[] = ["active", "invited", "disabled"];
    const roles: Role[] = ["Owner", "Editor", "Viewer"];
    const [total, ...rest] = await Promise.all([count({}), ...statuses.map((status) => count({ status })), ...roles.map((role) => count({ role }))]);
    return {
      total,
      status: { active: rest[0], invited: rest[1], disabled: rest[2] },
      role: { Owner: rest[3], Editor: rest[4], Viewer: rest[5] },
    };
  }

  // One-time link. A user without a password gets an invite link, the others a reset link.
  // The token is shown once and only its hash is stored.
  async issueToken(user: UserRecord) {
    const kind = user.passwordHash ? "reset" : "invite";
    const expiresAt = new Date(Date.now() + (kind === "reset" ? RESET_MS : INVITE_MS));
    const token = randomBytes(32).toString("base64url");
    await this.store.createToken(kind, sha(token), user.id, expiresAt);
    return { token, kind, expiresAt: expiresAt.toISOString() };
  }

  async create(input: { email: string; name: string; role: Role }) {
    try {
      const user = await this.store.createUser({ email: input.email.trim().toLowerCase(), name: input.name.trim(), role: input.role });
      return { user: userView(user), invite: await this.issueToken(user) };
    } catch (err) {
      if (err instanceof DuplicateEmailError) throw new ConflictException(err.message);
      throw err;
    }
  }

  async update(actor: UserRecord, id: string, body: { name?: string; role?: Role; active?: boolean }) {
    const target = await this.store.findUserById(id);
    if (!target) throw new NotFoundException();
    const patch = { ...body, ...(body.name !== undefined ? { name: body.name.trim() } : {}) };
    const changesAccess = (patch.role !== undefined && patch.role !== target.role) || (patch.active !== undefined && patch.active !== target.active);
    if (changesAccess && target.id === actor.id) throw new ConflictException("You cannot change your own role or disable your own account.");
    const losesOwner = isActiveOwner(target) && ((patch.role !== undefined && patch.role !== "Owner") || patch.active === false);
    if (losesOwner && (await this.store.countActiveOwners()) <= 1) throw new ConflictException("At least one active Owner is required.");

    const updated = await this.store.updateUser(target.id, patch);
    if (!updated) throw new NotFoundException();
    // Role changes apply on the next request. A blocked user is signed out everywhere.
    if (patch.active === false) await this.store.deleteSessionsForUser(target.id);
    return { user: userView(updated) };
  }

  async remove(actor: UserRecord, id: string): Promise<void> {
    const target = await this.store.findUserById(id);
    if (!target) throw new NotFoundException();
    if (target.id === actor.id) throw new ConflictException("You cannot delete your own account.");
    if (isActiveOwner(target) && (await this.store.countActiveOwners()) <= 1) throw new ConflictException("At least one active Owner is required.");
    await this.store.deleteUser(target.id);
  }

  async link(id: string) {
    const target = await this.store.findUserById(id);
    if (!target) throw new NotFoundException();
    if (!target.active) throw new ConflictException("This user is disabled. Enable the account first.");
    return this.issueToken(target);
  }

  async getPermissions(): Promise<{ permissions: Permissions }> {
    return { permissions: await this.store.getPermissions() };
  }

  async setPermissions(p: Permissions): Promise<{ permissions: Permissions }> {
    const clean: Permissions = {};
    for (const role of ["Editor", "Viewer"] as const) {
      const list = p[role];
      if (list) clean[role] = [...new Set(list)];
    }
    await this.store.setPermissions(clean);
    return { permissions: clean };
  }
}
