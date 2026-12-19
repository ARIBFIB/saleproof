import { hashPassword } from "../../src/auth/password";
import type { AuthStore, SessionRecord, TokenKind, UserRecord } from "../../src/auth/store";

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
  const store: AuthStore = {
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
  };
  return { store, users, sessions, tokens };
}
