import request from "supertest";
import { describe, expect, it } from "vitest";
import { sha } from "../src/auth/session";
import { startApp } from "./helpers/app";
import { owner } from "./helpers/memoryStore";

const PASS = "correct-horse-battery";

describe("health and docs", () => {
  it("health is ok with security headers, unknown route is 404, docs are served", async () => {
    const { app, call } = await startApp();
    const res = await request(app.getHttpServer()).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "connected" });
    expect(res.headers["x-content-type-options"]).toBeTruthy();
    expect((await call("GET", "/nope")).json().error).toBe("Not found.");
    const docs = (await call("GET", "/docs-json")).json();
    expect(Object.keys(docs.paths)).toContain("/auth/login");
    expect(docs.paths["/auth/login"].post.requestBody.content["application/json"].schema.required).toContain("email");
    await app.close();
  });
});

describe("auth", () => {
  it("login, me, logout", async () => {
    const { app, call, sessions } = await startApp([await owner()]);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode).toBe(401);
    expect((await call("POST", "/auth/login", {}, { email: "nobody@x.com", password: PASS })).statusCode).toBe(401);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS, extra: 1 })).statusCode).toBe(400);

    const ok = await call("POST", "/auth/login", {}, { email: " BOSS@x.com ", password: PASS });
    expect(ok.statusCode).toBe(200);
    const { token, user } = ok.json();
    expect(user).toEqual({ name: "Boss", email: "boss@x.com", role: "Owner" });
    expect(sessions.has(sha(token))).toBe(true);

    const auth = { authorization: "Bearer " + token };
    expect((await call("GET", "/auth/me")).statusCode).toBe(401);
    expect((await call("GET", "/auth/me", auth)).json().user.email).toBe("boss@x.com");
    expect((await call("POST", "/auth/logout", auth)).statusCode).toBe(204);
    expect((await call("GET", "/auth/me", auth)).statusCode).toBe(401);
    await app.close();
  });

  it("blocked user and expired session cannot sign in", async () => {
    const { app, call, sessions } = await startApp([await owner({ active: false })]);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS })).statusCode).toBe(401);
    sessions.set(sha("old-token"), { userId: "a".repeat(24), expiresAt: new Date(Date.now() - 1000) });
    expect((await call("GET", "/auth/me", { authorization: "Bearer old-token" })).statusCode).toBe(401);
    await app.close();
  });

  it("change password signs out other devices, keeps this one", async () => {
    const { app, call, sessions } = await startApp([await owner()]);
    const login = async () => (await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS })).json().token as string;
    const t1 = await login();
    const t2 = await login();
    const h = { authorization: "Bearer " + t1 };
    expect((await call("POST", "/auth/change-password", h, { current: "nope", password: "a-brand-new-password" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/change-password", h, { current: PASS, password: "short" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/change-password", h, { current: PASS, password: "a-brand-new-password" })).statusCode).toBe(204);
    expect(sessions.has(sha(t1))).toBe(true);
    expect(sessions.has(sha(t2))).toBe(false);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "a-brand-new-password" })).statusCode).toBe(200);
    await app.close();
  });

  it("reset link works once", async () => {
    const { app, call, store } = await startApp([await owner()]);
    const token = "r".repeat(40);
    await store.createToken("reset", sha(token), "a".repeat(24), new Date(Date.now() + 60000));
    expect((await call("POST", "/auth/reset-password", {}, { token: "x".repeat(40), password: "a-brand-new-password" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/reset-password", {}, { token, password: "a-brand-new-password" })).statusCode).toBe(204);
    expect((await call("POST", "/auth/reset-password", {}, { token, password: "another-new-password" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "a-brand-new-password" })).statusCode).toBe(200);
    await app.close();
  });

  it("login is rate limited (5 per minute)", async () => {
    const { app, call } = await startApp([await owner()]);
    for (let i = 0; i < 5; i++) expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode).toBe(401);
    expect((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode).toBe(429);
    await app.close();
  });
});
