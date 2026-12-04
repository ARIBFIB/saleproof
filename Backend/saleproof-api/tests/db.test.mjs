// Real database test. Skipped in "npm test". Run it with:  npm run test:db
// It uses a throw-away database (saleproof_test_xxxx) on your cluster and deletes it at the end.
// Your real data in "saleproof" is never touched.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
let app;
let ownerH;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await User.create({ email: "owner@test.com", name: "Owner", role: "Owner", active: true, passwordHash: await hashPassword("owner-password-1") });
  await User.create({ email: "legacy@test.com", name: "Legacy Editor", role: "Editor", passwordHash: await hashPassword("legacy-password-1") });
  app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: pingDb, store: mongoStore, admin: mongoStore });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "owner@test.com", password: "owner-password-1" } });
  assert.equal(res.statusCode, 200);
  ownerH = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  await app.close();
  for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  await closeDb();
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

test("database: health, login saved lastLoginAt, indexes exist", { skip }, async () => {
  assert.equal((await call("GET", "/health")).statusCode, 200);
  const u = await User.findOne({ email: "owner@test.com" }).lean();
  assert.ok(u.lastLoginAt instanceof Date);
  const idx = Object.keys(await User.collection.indexInformation());
  assert.ok(idx.includes("email_1"));
  assert.ok(idx.includes("role_1_active_1"));
});

test("database: list with search / status / role / sort / pages (sanitizeFilter safe)", { skip }, async () => {
  const mk = (n, role) => call("POST", "/admin/users", ownerH, { email: `u${n}@test.com`, name: `Person ${n}`, role });
  for (let i = 1; i <= 5; i++) assert.equal((await mk(i, i % 2 ? "Viewer" : "Editor")).statusCode, 201);
  assert.equal((await mk(1, "Viewer")).statusCode, 409, "duplicate email");
  const list = async (qs) => (await call("GET", "/admin/users" + qs, ownerH)).json();
  assert.equal((await list("")).total, 7);
  assert.equal((await list("?status=invited")).total, 5);
  assert.equal((await list("?status=active")).total, 2, "legacy user without 'active' field counts as active");
  assert.equal((await list("?search=person%203")).total, 1);
  assert.equal((await list("?search=.*")).total, 0, "regex characters are plain text");
  assert.equal((await list("?role=Editor&status=invited")).total, 2);
  const p2 = await list("?limit=3&page=2&sort=-email");
  assert.equal(p2.items.length, 3);
  assert.equal(p2.pages, 3);
  assert.deepEqual((await list("?limit=7&sort=email")).items.map((x) => x.email), ["legacy@test.com", "owner@test.com", "u1@test.com", "u2@test.com", "u3@test.com", "u4@test.com", "u5@test.com"]);
});

test("database: invite link works once; reset ends sessions; block and delete", { skip }, async () => {
  const created = (await call("POST", "/admin/users", ownerH, { email: "flow@test.com", name: "Flow", role: "Editor" })).json();
  const token = created.invite.token;
  assert.equal((await call("POST", "/auth/reset-password", {}, { token, password: "flow-password-1" })).statusCode, 204);
  assert.equal((await call("POST", "/auth/reset-password", {}, { token, password: "flow-password-2" })).statusCode, 400);
  const login = await call("POST", "/auth/login", {}, { email: "flow@test.com", password: "flow-password-1" });
  assert.equal(login.statusCode, 200);
  const h = { authorization: "Bearer " + login.json().token };
  assert.equal((await call("GET", "/auth/me", h)).statusCode, 200);
  assert.equal((await call("PATCH", "/admin/users/" + created.user.id, ownerH, { active: false })).json().user.status, "disabled");
  assert.equal((await call("GET", "/auth/me", h)).statusCode, 401);
  assert.equal((await call("DELETE", "/admin/users/" + created.user.id, ownerH)).statusCode, 204);
  assert.equal(await User.countDocuments({ email: "flow@test.com" }), 0);
  assert.equal(await mongoose.connection.collection("authtokens").countDocuments({ userId: created.user.id }), 0);
});

test("database: last Owner is protected; permissions are saved", { skip }, async () => {
  const me = (await call("GET", "/admin/users?search=owner@test.com", ownerH)).json().items[0];
  assert.equal((await call("DELETE", "/admin/users/" + me.id, ownerH)).statusCode, 409);
  assert.equal(await mongoStore.countActiveOwners(), 1);
  const put = await call("PUT", "/admin/permissions", ownerH, { Editor: ["/ads-manager"] });
  assert.equal(put.statusCode, 200);
  assert.deepEqual((await call("GET", "/admin/permissions", ownerH)).json(), { permissions: { Editor: ["/ads-manager"] } });
  assert.equal((await call("PUT", "/admin/permissions", ownerH, { Viewer: ["/settings"] })).statusCode, 200);
  assert.deepEqual((await call("GET", "/admin/permissions", ownerH)).json(), { permissions: { Viewer: ["/settings"] } });
});
