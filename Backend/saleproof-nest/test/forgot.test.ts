import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config/config";
import { resetLink } from "../src/mail/mail";
import { startApp } from "./helpers/app";
import { owner } from "./helpers/memoryStore";

const NEW_PASS = "a-brand-new-password";

describe("forgot password", () => {
  it("sends a reset token to a real user, and the token works once", async () => {
    const { app, call, sent } = await startApp([await owner()]);
    const res = await call("POST", "/auth/forgot-password", {}, { email: " BOSS@x.com " });
    expect(res.statusCode).toBe(204);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].to).toBe("boss@x.com");
    expect((await call("POST", "/auth/reset-password", {}, { token: sent[0].token, password: NEW_PASS })).statusCode).toBe(204);
    expect((await call("POST", "/auth/reset-password", {}, { token: sent[0].token, password: "another-new-password" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: NEW_PASS })).statusCode).toBe(200);
    await app.close();
  });

  // Each app allows 3 requests a minute here, so every test stays within that.
  it("answers the same for unknown and blocked users, and sends nothing", async () => {
    const { app, call, sent } = await startApp([await owner(), await owner({ id: "c".repeat(24), email: "off@x.com", active: false })]);
    const known = await call("POST", "/auth/forgot-password", {}, { email: "boss@x.com" });
    for (const email of ["nobody@x.com", "off@x.com"]) {
      const res = await call("POST", "/auth/forgot-password", {}, { email });
      expect(res.statusCode).toBe(known.statusCode);
      expect(res.body).toBe(known.body);
    }
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("boss@x.com");
    await app.close();
  });

  it("sends nothing to a user who was invited but never set a password, or for a malformed email", async () => {
    const { app, call, sent } = await startApp([await owner({ id: "d".repeat(24), email: "new@x.com", passwordHash: "" })]);
    expect((await call("POST", "/auth/forgot-password", {}, { email: "new@x.com" })).statusCode).toBe(204);
    expect((await call("POST", "/auth/forgot-password", {}, { email: "not an email" })).statusCode).toBe(204);
    await new Promise((r) => setTimeout(r, 50));
    expect(sent).toHaveLength(0);
    await app.close();
  });

  it("a newer request replaces the older token", async () => {
    const { app, call, sent } = await startApp([await owner()]);
    await call("POST", "/auth/forgot-password", {}, { email: "boss@x.com" });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await call("POST", "/auth/forgot-password", {}, { email: "boss@x.com" });
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect((await call("POST", "/auth/reset-password", {}, { token: sent[0].token, password: NEW_PASS })).statusCode).toBe(400);
    expect((await call("POST", "/auth/reset-password", {}, { token: sent[1].token, password: NEW_PASS })).statusCode).toBe(204);
    await app.close();
  });

  it("refuses a missing email and unknown fields", async () => {
    const { app, call } = await startApp([await owner()]);
    expect((await call("POST", "/auth/forgot-password", {}, {})).statusCode).toBe(400);
    expect((await call("POST", "/auth/forgot-password", {}, { email: "a@x.com", extra: 1 })).statusCode).toBe(400);
    await app.close();
  });

  it("is rate limited (3 per minute)", async () => {
    const { app, call } = await startApp([await owner()]);
    for (let i = 0; i < 3; i++) expect((await call("POST", "/auth/forgot-password", {}, { email: "boss@x.com" })).statusCode).toBe(204);
    expect((await call("POST", "/auth/forgot-password", {}, { email: "boss@x.com" })).statusCode).toBe(429);
    await app.close();
  });
});

describe("mail settings", () => {
  const base = { MONGODB_URI: "mongodb://localhost/x" };
  it("builds the reset link from ADMIN_URL", () => {
    expect(resetLink("https://admin.example.com/", "a b")).toBe("https://admin.example.com/reset-password?token=a%20b");
  });
  it("logs links in development, sends nothing in production, and refuses bad values", () => {
    expect(loadConfig(base).mailMode).toBe("log");
    expect(loadConfig({ ...base, NODE_ENV: "production" }).mailMode).toBe("off");
    expect(loadConfig({ ...base, NODE_ENV: "production", MAIL_MODE: "log" }).mailMode).toBe("log");
    expect(loadConfig({ ...base, ADMIN_URL: "https://admin.example.com/" }).adminUrl).toBe("https://admin.example.com");
    expect(() => loadConfig({ ...base, MAIL_MODE: "smtp" })).toThrow(/MAIL_MODE/);
    expect(() => loadConfig({ ...base, ADMIN_URL: "admin.example.com" })).toThrow(/ADMIN_URL/);
  });
});
