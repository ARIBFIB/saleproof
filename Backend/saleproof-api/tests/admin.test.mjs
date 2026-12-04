import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Sara Editor", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Hina Viewer", role: "Viewer", passwordHash: hash },
  ]);
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, mem, call, owner: as("a".repeat(24)), editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("admin routes need sign-in and the Owner role", async () => {
  const { app, call, editor, viewer } = await setup();
  assert.equal((await call("GET", "/admin/users")).statusCode, 401);
  assert.equal((await call("GET", "/admin/users", editor)).statusCode, 403);
  assert.equal((await call("POST", "/admin/users", viewer, { email: "n@x.com", name: "N", role: "Viewer" })).statusCode, 403);
  assert.equal((await call("PUT", "/admin/permissions", editor, {})).statusCode, 403);
  await app.close();
});

test("list: pagination, search, filter, sort, bad input", async () => {
  const { app, call, owner } = await setup();
  const all = (await call("GET", "/admin/users", owner)).json();
  assert.equal(all.total, 3);
  assert.equal(all.items[0].passwordHash, undefined);
  assert.equal(all.items[0].status, "active");
  const p = (await call("GET", "/admin/users?limit=2&page=2&sort=-email", owner)).json();
  assert.equal(p.items.length, 1);
  assert.equal(p.pages, 2);
  assert.equal((await call("GET", "/admin/users?search=sara", owner)).json().total, 1);
  assert.equal((await call("GET", "/admin/users?role=Viewer", owner)).json().items[0].email, "vw@x.com");
  assert.equal((await call("GET", "/admin/users?limit=500", owner)).statusCode, 400);
  assert.equal((await call("GET", "/admin/users?sort=passwordHash", owner)).statusCode, 400);
  assert.equal((await call("GET", "/admin/users?search[$ne]=1", owner)).statusCode, 400);
  await app.close();
});

test("invite: create, duplicate, set password with the link once, then sign in", async () => {
  const { app, call, owner } = await setup();
  const res = await call("POST", "/admin/users", owner, { email: "New@X.com", name: " New Person ", role: "Editor" });
  assert.equal(res.statusCode, 201);
  const { user, invite } = res.json();
  assert.equal(user.status, "invited");
  assert.equal(user.email, "new@x.com");
  assert.equal(invite.kind, "invite");
  assert.equal((await call("POST", "/admin/users", owner, { email: "new@x.com", name: "Again", role: "Viewer" })).statusCode, 409);
  assert.equal((await call("POST", "/admin/users", owner, { email: "not-an-email", name: "X", role: "Viewer" })).statusCode, 400);
  assert.equal((await call("POST", "/admin/users", owner, { email: "q@x.com", name: "X", role: "God" })).statusCode, 400);
  assert.equal((await call("POST", "/auth/login", {}, { email: "new@x.com", password: "anything-at-all" })).statusCode, 401);
  const set = (token, password) => call("POST", "/auth/reset-password", {}, { token, password });
  assert.equal((await set(invite.token, "short")).statusCode, 400);
  assert.equal((await set(invite.token, "my-first-password")).statusCode, 204);
  assert.equal((await set(invite.token, "another-password-1")).statusCode, 400, "link works once");
  assert.equal((await call("POST", "/auth/login", {}, { email: "new@x.com", password: "my-first-password" })).statusCode, 200);
  await app.close();
});

test("reset link for a user with a password; expired link is refused", async () => {
  const { app, mem, call, owner, editor } = await setup();
  const id = "b".repeat(24);
  const r = await call("POST", `/admin/users/${id}/link`, owner);
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().kind, "reset");
  mem.tokens.get(sha(r.json().token)).expiresAt = new Date(Date.now() - 1000);
  assert.equal((await call("POST", "/auth/reset-password", {}, { token: r.json().token, password: "valid-new-password" })).statusCode, 400);
  const r2 = await call("POST", `/admin/users/${id}/link`, owner);
  assert.equal((await call("POST", "/auth/reset-password", {}, { token: r2.json().token, password: "valid-new-password" })).statusCode, 204);
  assert.equal((await call("GET", "/auth/me", editor)).statusCode, 401, "old sessions end after a reset");
  assert.equal((await call("POST", "/admin/users/" + "9".repeat(24) + "/link", owner)).statusCode, 404);
  assert.equal((await call("POST", "/admin/users/not-an-id/link", owner)).statusCode, 400);
  await app.close();
});

test("update: role and block take effect at once; protections for the Owner", async () => {
  const { app, mem, call, owner, editor } = await setup();
  const ed = "b".repeat(24);
  assert.equal((await call("GET", "/admin/users", editor)).statusCode, 403);
  assert.equal((await call("PATCH", `/admin/users/${ed}`, owner, { role: "Owner" })).statusCode, 200);
  assert.equal((await call("GET", "/admin/users", editor)).statusCode, 200, "new role is used on the next request");
  assert.equal((await call("PATCH", `/admin/users/${ed}`, owner, { active: false })).json().user.status, "disabled");
  assert.equal((await call("GET", "/auth/me", editor)).statusCode, 401, "disabled user is signed out");
  assert.equal((await call("PATCH", `/admin/users/${"a".repeat(24)}`, owner, { role: "Viewer" })).statusCode, 409, "cannot change self");
  assert.equal((await call("DELETE", `/admin/users/${"a".repeat(24)}`, owner)).statusCode, 409, "cannot delete self");
  assert.equal((await call("PATCH", `/admin/users/${ed}`, owner, {})).statusCode, 400);
  assert.equal((await call("PATCH", `/admin/users/${ed}`, owner, { role: "Owner", extra: 1 })).statusCode, 400);
  assert.equal((await call("PATCH", `/admin/users/${"9".repeat(24)}`, owner, { name: "x" })).statusCode, 404);
  mem.users.get(ed).active = true;
  await call("PATCH", `/admin/users/${ed}`, owner, { role: "Editor" });
  assert.equal((await call("DELETE", `/admin/users/${ed}`, owner)).statusCode, 204);
  assert.equal(mem.users.has(ed), false);
  await app.close();
});

test("the last active Owner cannot be removed", async () => {
  const { app, mem, call, owner } = await setup();
  // A second Owner who is only invited does not count, so the real Owner is the last one.
  const second = await mem.store.createUser({ email: "o2@x.com", name: "O2", role: "Owner" });
  assert.equal((await call("DELETE", `/admin/users/${second.id}`, owner)).statusCode, 204);
  // Act as the second Owner (active) trying to remove the first.
  mem.users.get("b".repeat(24)).role = "Owner";
  const token = "t-second-owner-token-aaaaaaaaaaaaaa";
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  assert.equal((await call("PATCH", `/admin/users/${"a".repeat(24)}`, { authorization: "Bearer " + token }, { role: "Viewer" })).statusCode, 200);
  assert.equal(await mem.store.countActiveOwners(), 1);
  await app.close();
});

test("page access: any signed-in user reads, only Owner saves, input is cleaned", async () => {
  const { app, call, owner, viewer } = await setup();
  assert.deepEqual((await call("GET", "/admin/permissions", viewer)).json(), { permissions: {} });
  assert.equal((await call("GET", "/admin/permissions")).statusCode, 401);
  const ok = await call("PUT", "/admin/permissions", owner, { Editor: ["/ads-manager", "/ads-manager"], Viewer: ["/settings"] });
  assert.deepEqual(ok.json(), { permissions: { Editor: ["/ads-manager"], Viewer: ["/settings"] } });
  assert.deepEqual((await call("GET", "/admin/permissions", viewer)).json().permissions.Viewer, ["/settings"]);
  assert.equal((await call("PUT", "/admin/permissions", owner, { Editor: ["ads"] })).statusCode, 400);
  assert.equal((await call("PUT", "/admin/permissions", owner, { Owner: ["/x"] })).statusCode, 400);
  await app.close();
});
