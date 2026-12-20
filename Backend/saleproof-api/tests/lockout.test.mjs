import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { createLockout } from "../src/auth/lockout.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";

test("lockout: locks after max wrong tries and opens again after the lock time", () => {
  let t = 0;
  const l = createLockout({ max: 3, windowMs: 1000, lockMs: 5000, now: () => t });
  l.fail("a@x.com");
  l.fail("a@x.com");
  assert.equal(l.wait("a@x.com"), 0);
  l.fail("a@x.com");
  assert.equal(l.wait("a@x.com"), 5);
  assert.equal(l.wait("other@x.com"), 0, "only that email is locked");
  t = 4000;
  assert.equal(l.wait("a@x.com"), 1);
  t = 5000;
  assert.equal(l.wait("a@x.com"), 0);
});

test("lockout: a right password starts the count again; old wrong tries expire", () => {
  let t = 0;
  const l = createLockout({ max: 3, windowMs: 1000, lockMs: 5000, now: () => t });
  l.fail("b@x.com");
  l.fail("b@x.com");
  l.clear("b@x.com");
  l.fail("b@x.com");
  l.fail("b@x.com");
  assert.equal(l.wait("b@x.com"), 0);
  t = 1500;
  l.fail("b@x.com");
  l.fail("b@x.com");
  assert.equal(l.wait("b@x.com"), 0, "the earlier tries are older than the window");
  l.fail("b@x.com");
  assert.ok(l.wait("b@x.com") > 0);
});

test("lockout: memory stays bounded with endless different emails", () => {
  const l = createLockout({ max: 1, maxKeys: 5, lockMs: 60_000 });
  for (let i = 0; i < 50; i++) l.fail("e" + i + "@x.com");
  assert.ok(l.wait("e49@x.com") > 0, "the newest is kept");
  assert.equal(l.wait("e0@x.com"), 0, "the oldest was dropped");
});

async function setup(max) {
  const mem = await memoryStore([await owner({ id: "u1" })]);
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, lockout: createLockout({ max }) },
  );
  const login = (payload) => app.inject({ method: "POST", url: "/auth/login", payload });
  return { app, login };
}

test("login: after too many wrong passwords even the right one is refused (429 + retry-after)", async () => {
  const { app, login } = await setup(2);
  assert.equal((await login({ email: "o@x.com", password: "nope" })).statusCode, 401);
  assert.equal((await login({ email: "o@x.com", password: "nope" })).statusCode, 401);
  const res = await login({ email: " O@X.com ", password: "correct-horse-1" });
  assert.equal(res.statusCode, 429);
  assert.match(res.json().error, /failed attempts/);
  assert.ok(Number(res.headers["retry-after"]) > 0);
  await app.close();
});

test("login: an email with no account is locked the same way (nobody can tell which emails exist)", async () => {
  const { app, login } = await setup(2);
  assert.equal((await login({ email: "ghost@x.com", password: "nope" })).statusCode, 401);
  assert.equal((await login({ email: "ghost@x.com", password: "nope" })).statusCode, 401);
  const res = await login({ email: "ghost@x.com", password: "nope" });
  assert.equal(res.statusCode, 429);
  assert.match(res.json().error, /failed attempts/);
  await app.close();
});
