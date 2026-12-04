import { DuplicateEmailError, statusOf } from "../../src/auth/store.ts";
import { hashPassword } from "../../src/auth/password.ts";

// In-memory version of the auth + admin store, same behaviour as mongoStore.
export async function memoryStore(seed = []) {
  const users = new Map();
  const sessions = new Map();
  const tokens = new Map();
  let perms = {};
  let n = 0;
  const add = (u) => {
    const id = u.id ?? (++n).toString(16).padStart(24, "0");
    const rec = { lastLoginAt: null, createdAt: new Date(), active: true, passwordHash: "", ...u, id };
    users.set(id, rec);
    return rec;
  };
  for (const u of seed) add(u);

  const store = {
    findUserByEmail: async (e) => [...users.values()].find((u) => u.email === e) ?? null,
    findUserById: async (id) => users.get(id) ?? null,
    touchLogin: async (id) => void (users.get(id).lastLoginAt = new Date()),
    setPassword: async (id, h) => void (users.get(id).passwordHash = h),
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
    listUsers: async (q) => {
      let list = [...users.values()];
      if (q.role) list = list.filter((u) => u.role === q.role);
      if (q.status) list = list.filter((u) => statusOf(u) === q.status);
      if (q.search) list = list.filter((u) => (u.name + " " + u.email).toLowerCase().includes(q.search.toLowerCase()));
      const desc = q.sort.startsWith("-");
      const key = q.sort.replace("-", "");
      list.sort((a, b) => (String(a[key] ?? "") < String(b[key] ?? "") ? -1 : 1) * (desc ? -1 : 1));
      return { items: list.slice((q.page - 1) * q.limit, q.page * q.limit), total: list.length };
    },
    createUser: async (i) => {
      if ([...users.values()].some((u) => u.email === i.email)) throw new DuplicateEmailError();
      return add({ ...i });
    },
    updateUser: async (id, p) => (users.has(id) ? Object.assign(users.get(id), p) : null),
    deleteUser: async (id) => users.delete(id),
    countActiveOwners: async () => [...users.values()].filter((u) => u.role === "Owner" && statusOf(u) === "active").length,
    getPermissions: async () => perms,
    setPermissions: async (p) => void (perms = p),
  };
  return { store, users, sessions, tokens };
}

export async function owner(extra = {}) {
  return { email: "o@x.com", name: "Owner", role: "Owner", passwordHash: await hashPassword("correct-horse-1"), ...extra };
}
