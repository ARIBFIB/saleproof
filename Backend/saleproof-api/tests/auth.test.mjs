import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { hashPassword, verifyPassword } from "../src/auth/password.ts";

async function setup() {
  const user = { id: "u1", email: "o@x.com", name: "O", role: "Owner", active: true, passwordHash: await hashPassword("correct-horse-1") };
  const sessions = new Map();
  const store = {
    findUserByEmail: async (e) => (e === user.email ? user : null),
    findUserById: async (id) => (id === user.id ? user : null),
    createSession: async (h, userId, expiresAt) => void sessions.set(h, { userId, expiresAt }),
    findSession: async (h) => sessions.get(h) ?? null,
    deleteSession: async (h) => void sessions.delete(h),
  };
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store });
  const login = (payload) => app.inject({ method: "POST", url: "/auth/login", payload });
  return { app, user, sessions, login };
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
