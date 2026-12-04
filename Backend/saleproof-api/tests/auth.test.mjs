import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { hashPassword, verifyPassword } from "../src/auth/password.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";

async function setup() {
  const mem = await memoryStore([await owner({ id: "u1" })]);
  const user = mem.users.get("u1");
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store });
  const login = (payload) => app.inject({ method: "POST", url: "/auth/login", payload });
  return { app, user, sessions: mem.sessions, mem, login };
}

test("password hashing", async () => {
  const h = await hashPassword("abc12345678");
  assert.ok(await verifyPassword("abc12345678", h));
  assert.ok(!(await verifyPassword("abc12345679", h)));
});

test("login, me, logout; blocked user loses access", async () => {
  const { app, user, sessions, login } = await setup();
  assert.equal((await login({ email: "o@x.com", password: "nope" })).statusCode, 401);
  const res = await login({ email: " O@X.com ", password: "correct-horse-1" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().user.passwordHash, undefined);
  assert.ok(user.lastLoginAt instanceof Date, "last login is saved");
  const headers = { authorization: "Bearer " + res.json().token };
  assert.ok(!sessions.has(res.json().token), "raw token is not stored");
  assert.equal((await app.inject({ url: "/auth/me", headers })).statusCode, 200);
  user.active = false;
  assert.equal((await app.inject({ url: "/auth/me", headers })).statusCode, 401);
  user.active = true;
  await app.inject({ method: "POST", url: "/auth/logout", headers });
  assert.equal((await app.inject({ url: "/auth/me", headers })).statusCode, 401);
  await app.close();
});

test("bad input is refused and repeated tries are limited", async () => {
  const { app, login } = await setup();
  assert.equal((await login({ email: { $ne: null }, password: "x" })).statusCode, 400);
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await login({ email: "o@x.com", password: "nope" })).statusCode;
  assert.equal(last, 429);
  await app.close();
});

test("change password keeps this session, ends the others, checks the old password", async () => {
  const { app, sessions, login } = await setup();
  const a = (await login({ email: "o@x.com", password: "correct-horse-1" })).json().token;
  const b = (await login({ email: "o@x.com", password: "correct-horse-1" })).json().token;
  const change = (payload) => app.inject({ method: "POST", url: "/auth/change-password", headers: { authorization: "Bearer " + a }, payload });
  assert.equal((await change({ current: "wrong", password: "a-brand-new-pass" })).statusCode, 400);
  assert.equal((await change({ current: "correct-horse-1", password: "short" })).statusCode, 400);
  assert.equal((await change({ current: "correct-horse-1", password: "a-brand-new-pass" })).statusCode, 204);
  assert.equal((await app.inject({ url: "/auth/me", headers: { authorization: "Bearer " + a } })).statusCode, 200);
  assert.equal((await app.inject({ url: "/auth/me", headers: { authorization: "Bearer " + b } })).statusCode, 401);
  assert.equal(sessions.size, 1);
  assert.equal((await app.inject({ method: "POST", url: "/auth/change-password", payload: { current: "x", password: "a-brand-new-pass" } })).statusCode, 401);
  await app.close();
});
