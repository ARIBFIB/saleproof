import { randomBytes } from "node:crypto";
import { BadRequestException, Inject, Injectable, Logger, type OnModuleInit, UnauthorizedException } from "@nestjs/common";
import { MAILER, type Mailer } from "../mail/mail";
import { hashPassword, verifyPassword } from "./password";
import { sha } from "./session";
import type { AuthStore, UserRecord } from "./store";
import { AUTH_STORE } from "./tokens";

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const TAB_MS = 12 * 60 * 60 * 1000;
const RESET_MS = 60 * 60 * 1000;

export const publicUser = (u: UserRecord) => ({ name: u.name, email: u.email, role: u.role });

@Injectable()
export class AuthService implements OnModuleInit {
  // Checked when the email is unknown, so both cases take the same time.
  private dummy = "";
  private readonly log = new Logger("Auth");

  constructor(
    @Inject(AUTH_STORE) private readonly store: AuthStore,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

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

  // "Forgot password". The caller always gets the same answer straight away, whether or not the email has an account,
  // so nobody can find out who has one (not by the reply and not by how long it takes). The work happens afterwards.
  forgotPassword(email: string): void {
    void this.sendReset(email.trim().toLowerCase()).catch((err: unknown) => this.log.error("Password reset failed: " + (err instanceof Error ? err.message : String(err))));
  }

  private async sendReset(email: string): Promise<void> {
    const user = await this.store.findUserByEmail(email);
    // A user who never set a password uses the invite link an Owner gave them. A blocked user gets nothing.
    if (!user || !user.active || !user.passwordHash) return;
    const token = randomBytes(32).toString("base64url");
    await this.store.createToken("reset", sha(token), user.id, new Date(Date.now() + RESET_MS));
    await this.mailer.sendPasswordReset(user.email, token);
  }
}
