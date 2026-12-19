export type Role = "Owner" | "Editor" | "Viewer";
export type UserStatus = "active" | "invited" | "disabled";
export type UserRecord = {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  active: boolean;
  lastLoginAt: Date | null;
  createdAt: Date | null;
};
export type SessionRecord = { userId: string; expiresAt: Date };
export type TokenKind = "invite" | "reset";

// active = can sign in, invited = no password yet, disabled = blocked.
export function statusOf(u: Pick<UserRecord, "active" | "passwordHash">): UserStatus {
  if (!u.active) return "disabled";
  return u.passwordHash ? "active" : "invited";
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("This email is already in use.");
    this.name = "DuplicateEmailError";
  }
}

// What the login routes need from a database. Tests use a memory version.
export type AuthStore = {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  touchLogin(userId: string): Promise<void>;
  setPassword(userId: string, passwordHash: string): Promise<void>;
  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  // Ends every session of a user. exceptTokenHash keeps the one in use.
  deleteSessionsForUser(userId: string, exceptTokenHash?: string): Promise<void>;
  // One-time links (invite / password reset). A newer token of the same kind replaces the older one.
  createToken(kind: TokenKind, tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  // Returns the user once and deletes the token, so a link cannot be used twice.
  consumeToken(kind: TokenKind, tokenHash: string): Promise<{ userId: string } | null>;
};

export type Permissions = Partial<Record<"Editor" | "Viewer", string[]>>;

export type UserListQuery = {
  page: number;
  limit: number;
  sort: string;
  search?: string;
  role?: Role;
  status?: UserStatus;
};

// What the admin modules need from a database.
export type AdminStore = {
  listUsers(q: UserListQuery): Promise<{ items: UserRecord[]; total: number }>;
  createUser(input: { email: string; name: string; role: Role }): Promise<UserRecord>;
  updateUser(id: string, patch: { name?: string; role?: Role; active?: boolean }): Promise<UserRecord | null>;
  deleteUser(id: string): Promise<boolean>;
  countActiveOwners(): Promise<number>;
  getPermissions(): Promise<Permissions>;
  setPermissions(p: Permissions): Promise<void>;
};
