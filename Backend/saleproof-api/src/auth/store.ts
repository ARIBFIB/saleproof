export type Role = "Owner" | "Editor" | "Viewer";
export type UserRecord = { id: string; email: string; name: string; role: Role; passwordHash: string; active: boolean };
export type SessionRecord = { userId: string; expiresAt: Date };

// What the login routes need from a database. Tests use a memory version.
export type AuthStore = {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
};
