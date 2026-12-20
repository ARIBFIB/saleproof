import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";

async function setup(production = false) {
  const mem = await memoryStore([await owner({ id: "u1" })]);
  const app = await buildApp({ corsOrigins: [], logLevel: "silent", production }, { ping: async () => true, store: mem.store, admin: mem.store });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "o@x.com", password: "correct-horse-1" } });
  assert.equal(res.statusCode, 200);
  const setCookie = String(res.headers["set-cookie"]);
  const cookie = setCookie.split(";")[0] ?? "";
  return { app, mem, res, setCookie, cookie };
}

test("login sets an HttpOnly SameSite cookie (Secure only in production)", async () => {
  const dev = await setup(false);
  assert.match(dev.setCookie, /^sp_session=/);
  assert.match(dev.setCookie, /HttpOnly/);
  assert.match(dev.setCookie, /SameSite=Lax/);
  assert.doesNotMatch(dev.setCookie, /Secure/);
  await dev.app.close();
  const prod = await setup(true);
  assert.match(prod.setCookie, /Secure/);
  await prod.app.close();
});

test("a cookie alone signs a request in; a wrong cookie does not", async () => {
  const { app, cookie } = await setup();
  assert.equal((await app.inject({ url: "/auth/me", headers: { cookie } })).statusCode, 200);
  assert.equal((await app.inject({ url: "/auth/me", headers: { cookie: "sp_session=nope" } })).statusCode, 401);
  await app.close();
});

test("a cookie session that changes something needs the CSRF header", async () => {
  const { app, cookie } = await setup();
  const change = (headers) =>
    app.inject({ method: "POST", url: "/auth/change-password", headers, payload: { current: "wrong", password: "a-brand-new-pass" } });
  assert.equal((await change({ cookie })).statusCode, 401, "no header: not signed in");
  assert.equal((await change({ cookie, "x-sp-csrf": "1" })).statusCode, 400, "header: signed in (wrong current password)");
  await app.close();
});

test("a Bearer token still works and needs no CSRF header", async () => {
  const { app, res } = await setup();
  const headers = { authorization: "Bearer " + res.json().token };
  const r = await app.inject({ method: "POST", url: "/auth/change-password", headers, payload: { current: "wrong", password: "a-brand-new-pass" } });
  assert.equal(r.statusCode, 400);
  await app.close();
});

test("logout ends the session and clears the cookie", async () => {
  const { app, cookie, mem } = await setup();
  const out = await app.inject({ method: "POST", url: "/auth/logout", headers: { cookie } });
  assert.equal(out.statusCode, 204);
  assert.match(String(out.headers["set-cookie"]), /Max-Age=0/);
  assert.equal(mem.sessions.size, 0);
  assert.equal((await app.inject({ url: "/auth/me", headers: { cookie } })).statusCode, 401);
  await app.close();
});
