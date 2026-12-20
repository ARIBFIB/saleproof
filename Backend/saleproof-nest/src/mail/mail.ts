import { Logger } from "@nestjs/common";

// The only thing the app needs from "email". A real provider (SMTP, Resend, SES...) is one more class with this method.
export type Mailer = { sendPasswordReset(to: string, token: string): Promise<void> };
export const MAILER = Symbol("MAILER");
export type MailMode = "log" | "off";

export const resetLink = (adminUrl: string, token: string) => adminUrl.replace(/\/+$/, "") + "/reset-password?token=" + encodeURIComponent(token);

// Development: no email is sent, the reset link is written to the server log so you can open it yourself.
// Never use in production: anyone who can read the logs could take over an account.
export class LogMailer implements Mailer {
  private readonly log = new Logger("Mail");
  constructor(private readonly adminUrl: string) {}
  async sendPasswordReset(to: string, token: string): Promise<void> {
    this.log.warn("MAIL_MODE=log, no email sent. Reset link for " + to + ": " + resetLink(this.adminUrl, token));
  }
}

// Nothing is sent or logged. An Owner can still make a reset link in Admin Users.
export class NoMailer implements Mailer {
  async sendPasswordReset(): Promise<void> {}
}

export function makeMailer(mode: MailMode, adminUrl: string): Mailer {
  return mode === "log" ? new LogMailer(adminUrl) : new NoMailer();
}
