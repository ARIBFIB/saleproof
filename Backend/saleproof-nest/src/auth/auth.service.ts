import { randomBytes } from "node:crypto";
import { BadRequestException, Inject, Injectable, type OnModuleInit, UnauthorizedException } from "@nestjs/common";
import { hashPassword, verifyPassword } from "./password";
import { sha } from "./session";
import type { AuthStore, UserRecord } from "./store";
import { AUTH_STORE } from "./tokens";

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TAB_MS = 12 * 60 * 60 * 1000;

export const publicUser = (u: UserRecord) => ({ name: u.name, email: u.email, role: u.role });

@Injectable()
export class AuthService implements OnModuleInit {
  // Checked when the email is unknown, so both cases take the same time.
  private dummy = "";

  constructor(@Inject(AUTH_STORE) private readonly store: AuthStore) {}

  async onModuleInit(): Promise<void> {
    this.dummy = await hashPassword(randomBytes(16).toString("hex"));
  }

  async login(email: string, password: string, keep: boolean) {
    const user = await this.store.findUserByEmail(email.trim().toLowerCase());
    // An invited user has no password yet (empty hash), so the dummy is checked instead.
    const good = await verifyPassword(password, user?.passwordHash || this.dummy);
    if (!user || !good || !user.active) throw new UnauthorizedException("Wrong email or password.");
    const token = randomBytes(32).toString("base64url");
    await this.store.createSession(sha(token), user.id, new Date(Date.now() + (keep ? KEEP_MS : TAB_MS)));
    await this.store.touchLogin(user.id);
    return { token, user: publicUser(user) };
  }

  async logout(token: string): Promise<void> {
    if (token) await this.store.deleteSession(sha(token));
  }

  // Signed-in user changes their own password. Other devices are signed out.
  async changePassword(user: UserRecord, token: string, current: string, password: string): Promise<void> {
    if (!(await verifyPassword(current, user.passwordHash))) throw new BadRequestException("Current password is wrong.");
    await this.store.setPassword(user.id, await hashPassword(password));
    await this.store.deleteSessionsForUser(user.id, sha(token));
  }

  // Used by invite links and reset links. The token works once.
  async resetPassword(token: string, password: string): Promise<void> {
    const hash = sha(token);
    const found = (await this.store.consumeToken("reset", hash)) ?? (await this.store.consumeToken("invite", hash));
    const user = found ? await this.store.findUserById(found.userId) : null;
    if (!user || !user.active) throw new BadRequestException("This link is not valid or has expired.");
    await this.store.setPassword(user.id, await hashPassword(password));
    await this.store.deleteSessionsForUser(user.id);
  }
}
