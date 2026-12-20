import { hashPassword } from "../../src/auth/password";
import { DuplicateEmailError, statusOf, type AdminStore, type AuthStore, type Permissions, type SessionRecord, type TokenKind, type UserRecord } from "../../src/auth/store";

// In-memory version of the auth store, same behaviour as mongoStore.
export async function owner(extra: Partial<UserRecord> = {}): Promise<UserRecord> {
  return {
    id: "a".repeat(24),
    email: "boss@x.com",
    name: "Boss",
    role: "Owner",
    passwordHash: await hashPassword("correct-horse-battery"),
    active: true,
    lastLoginAt: null,
    createdAt: new Date(),
    ...extra,
  };
}

export function memoryStore(seed: UserRecord[] = []) {
  const users = new Map<string, UserRecord>(seed.map((u) => [u.id, u]));
  const sessions = new Map<string, SessionRecord>();
  const tokens = new Map<string, { kind: TokenKind; userId: string; expiresAt: Date }>();
  let permissions: Permissions = {};
  let nextId = 1;
  const store: AuthStore & AdminStore = {
    findUserByEmail: async (e) => [...users.values()].find((u) => u.email === e) ?? null,
    findUserById: async (id) => users.get(id) ?? null,
    touchLogin: async (id) => void (users.get(id)!.lastLoginAt = new Date()),
    setPassword: async (id, h) => void (users.get(id)!.passwordHash = h),
    createSession: async (h, userId, expiresAt) => void sessions.set(h, { userId, expiresAt }),
    findSession: async (h) => sessions.get(h) ?? null,
    deleteSession: async (h) => void sessions.delete(h),
    deleteSessionsForUser: async (userId, except) => {
      for (const [h, s] of sessions) if (s.userId === userId && h !== except) sessions.delete(h);
    },
    createToken: async (kind, h, userId, expiresAt) => {
      for (const [k, t] of tokens) if (t.userId === userId && t.kind === kind) tokens.delete(k);
      tokens.set(h, { kind, userId, expiresAt });
    },
    consumeToken: async (kind, h) => {
      const t = tokens.get(h);
      if (!t || t.kind !== kind || t.expiresAt.getTime() <= Date.now()) return null;
      tokens.delete(h);
      return { userId: t.userId };
    },

    // Admin side, same behaviour as mongoStore.
    listUsers: async (q) => {
      const needle = q.search?.toLowerCase();
      const rows = [...users.values()]
        .filter((u) => !q.role || u.role === q.role)
        .filter((u) => !q.status || statusOf(u) === q.status)
        .filter((u) => !needle || u.name.toLowerCase().includes(needle) || u.email.includes(needle));
      const desc = q.sort.startsWith("-");
      const key = q.sort.replace("-", "") as "name" | "email" | "createdAt" | "lastLoginAt";
      rows.sort((a, b) => {
        const x = a[key] instanceof Date ? (a[key] as Date).getTime() : String(a[key] ?? "").toLowerCase();
        const y = b[key] instanceof Date ? (b[key] as Date).getTime() : String(b[key] ?? "").toLowerCase();
        return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1);
      });
      return { items: rows.slice((q.page - 1) * q.limit, q.page * q.limit), total: rows.length };
    },
    createUser: async (input) => {
      if ([...users.values()].some((u) => u.email === input.email)) throw new DuplicateEmailError();
      const id = (nextId++).toString(16).padStart(24, "b");
      const user: UserRecord = { id, ...input, passwordHash: "", active: true, lastLoginAt: null, createdAt: new Date() };
      users.set(id, user);
      return user;
    },
    updateUser: async (id, patch) => {
      const u = users.get(id);
      if (!u) return null;
      Object.assign(u, patch);
      return u;
    },
    deleteUser: async (id) => {
      for (const [h, s] of sessions) if (s.userId === id) sessions.delete(h);
      for (const [h, t] of tokens) if (t.userId === id) tokens.delete(h);
      return users.delete(id);
    },
    countActiveOwners: async () => [...users.values()].filter((u) => u.role === "Owner" && statusOf(u) === "active").length,
    getPermissions: async () => permissions,
    setPermissions: async (p) => void (permissions = p),
  };
  return { store, users, sessions, tokens };
}
