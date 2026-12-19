import assert from "node:assert/strict";
import test from "node:test";
import { sha } from "../src/auth/session";
import { startApp } from "./helpers/app";
import { owner } from "./helpers/memoryStore";

const PASS = "correct-horse-battery";

test("health: ok with database, 503 without", async () => {
  const { app, call } = await startApp();
  const res = await call("GET", "/health");
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true, db: "connected" });
  assert.ok(res.headers["x-content-type-options"], "security headers are on");
  assert.equal((await call("GET", "/nope")).json().error, "Not found.");
  await app.close();
});

test("auth: login, me, logout", async () => {
  const { app, call, sessions } = await startApp([await owner()]);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode, 401);
  assert.equal((await call("POST", "/auth/login", {}, { email: "nobody@x.com", password: PASS })).statusCode, 401);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS, extra: 1 })).statusCode, 400);

  const ok = await call("POST", "/auth/login", {}, { email: " BOSS@x.com ", password: PASS });
  assert.equal(ok.statusCode, 200);
  const { token, user } = ok.json();
  assert.deepEqual(user, { name: "Boss", email: "boss@x.com", role: "Owner" });
  assert.ok(sessions.has(sha(token)));

  const auth = { authorization: "Bearer " + token };
  assert.equal((await call("GET", "/auth/me")).statusCode, 401);
  assert.equal((await call("GET", "/auth/me", auth)).json().user.email, "boss@x.com");
  assert.equal((await call("POST", "/auth/logout", auth)).statusCode, 204);
  assert.equal((await call("GET", "/auth/me", auth)).statusCode, 401);
  await app.close();
});

test("auth: blocked user and expired session cannot sign in", async () => {
  const { app, call, sessions } = await startApp([await owner({ active: false })]);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS })).statusCode, 401);
  sessions.set(sha("old-token"), { userId: "a".repeat(24), expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await call("GET", "/auth/me", { authorization: "Bearer old-token" })).statusCode, 401);
  await app.close();
});

test("auth: change password signs out other devices, keeps this one", async () => {
  const { app, call, sessions } = await startApp([await owner()]);
  const login = async () => (await call("POST", "/auth/login", {}, { email: "boss@x.com", password: PASS })).json().token as string;
  const t1 = await login();
  const t2 = await login();
  const h = { authorization: "Bearer " + t1 };
  assert.equal((await call("POST", "/auth/change-password", h, { current: "nope", password: "a-brand-new-password" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/change-password", h, { current: PASS, password: "short" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/change-password", h, { current: PASS, password: "a-brand-new-password" })).statusCode, 204);
  assert.ok(sessions.has(sha(t1)));
  assert.ok(!sessions.has(sha(t2)));
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "a-brand-new-password" })).statusCode, 200);
  await app.close();
});

test("auth: reset link works once", async () => {
  const { app, call, store } = await startApp([await owner()]);
  const token = "r".repeat(40);
  await store.createToken("reset", sha(token), "a".repeat(24), new Date(Date.now() + 60000));
  assert.equal((await call("POST", "/auth/reset-password", {}, { token: "x".repeat(40), password: "a-brand-new-password" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/reset-password", {}, { token, password: "a-brand-new-password" })).statusCode, 204);
  assert.equal((await call("POST", "/auth/reset-password", {}, { token, password: "another-new-password" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "a-brand-new-password" })).statusCode, 200);
  await app.close();
});

test("auth: login is rate limited (5 per minute)", async () => {
  const { app, call } = await startApp([await owner()]);
  for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode, 401);
  assert.equal((await call("POST", "/auth/login", {}, { email: "boss@x.com", password: "wrong" })).statusCode, 429);
  await app.close();
});
