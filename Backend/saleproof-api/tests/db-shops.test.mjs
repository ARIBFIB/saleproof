// Real database test for shops. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and deletes it at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { ensureShopIndexes, mongoShopStore, Shop } from "../src/shops/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
let app;
let h;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureShopIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: pingDb, store: mongoStore, admin: mongoStore, shops: mongoShopStore });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  await app.close();
  for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  await closeDb();
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

test("database shops: unique subdomain index, create, duplicate, case", { skip }, async () => {
  const idx = Object.keys(await Shop.collection.indexInformation());
  assert.ok(idx.includes("sub_1"));
  assert.ok(idx.includes("status_1_createdAt_-1"));
  const a = await call("POST", "/shops", h, { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders" });
  assert.equal(a.statusCode, 201);
  assert.equal((await call("POST", "/shops", h, { name: "Copy", sub: "ALI-traders" })).statusCode, 409);
  assert.equal(await Shop.countDocuments({ sub: "ali-traders" }), 1);
});

test("database shops: list filters, search, counts aggregate, sort, pages", { skip }, async () => {
  const names = ["Noor General", "Bismillah Kiryana", "Khan Mobile", "City Pharmacy", "Al-Madina Mart"];
  const ids = [];
  for (const [i, n] of names.entries()) {
    const r = await call("POST", "/shops", h, { name: n, city: i % 2 ? "Lahore" : "", sub: n.toLowerCase().replace(/[^a-z]+/g, "-") });
    assert.equal(r.statusCode, 201);
    ids.push(r.json().shop.id);
  }
  await call("PATCH", "/shops/" + ids[0], h, { status: "live" });
  await call("PATCH", "/shops/" + ids[1], h, { status: "live" });
  await call("PATCH", "/shops/" + ids[2], h, { status: "paused" });
  const list = async (qs) => (await call("GET", "/shops" + qs, h)).json();
  const all = await list("");
  assert.equal(all.total, 6);
  assert.deepEqual(all.counts, { total: 6, live: 2, pending: 3, paused: 1 });
  assert.equal(all.items[0].name, "Al-Madina Mart", "newest first by default");
  assert.equal((await list("?status=live")).total, 2);
  assert.equal((await list("?search=lahore")).total, 2);
  assert.equal((await list("?search=.*")).total, 0, "regex characters are plain text");
  assert.equal((await list("?search=KHAN")).items[0].sub, "khan-mobile");
  assert.deepEqual((await list("?sort=name&limit=2")).items.map((x) => x.name), ["Al-Madina Mart", "Ali Traders"]);
  const p3 = await list("?limit=4&page=2");
  assert.equal(p3.items.length, 2);
  assert.equal(p3.pages, 2);
  assert.equal(all.items.find((x) => x.sub === "ali-traders").city, "Rawalpindi");
  assert.equal(all.items.find((x) => x.sub === "noor-general").city, "-");
});

test("database shops: update with icon and dataset, rename conflict, delete", { skip }, async () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  const list = (await call("GET", "/shops?limit=100", h)).json().items;
  const ali = list.find((x) => x.sub === "ali-traders");
  const noor = list.find((x) => x.sub === "noor-general");
  const up = await call("PATCH", "/shops/" + ali.id, h, { icon: PNG, datasetId: "ds-1", city: "Pindi" });
  assert.equal(up.json().shop.icon, PNG);
  assert.equal(up.json().shop.datasetId, "ds-1");
  assert.equal((await call("PATCH", "/shops/" + ali.id, h, { icon: null })).json().shop.icon, undefined);
  assert.equal((await call("PATCH", "/shops/" + noor.id, h, { sub: "ali-traders" })).statusCode, 409);
  assert.equal((await call("PATCH", "/shops/" + noor.id, h, { sub: "noor-general" })).statusCode, 200);
  assert.deepEqual((await call("GET", "/shops/check-sub?sub=ali-traders&exceptId=" + ali.id, h)).json(), { ok: true, error: "" });
  assert.equal((await call("GET", "/shops/check-sub?sub=ali-traders", h)).json().ok, false);
  assert.equal((await call("DELETE", "/shops/" + noor.id, h)).statusCode, 204);
  assert.equal((await call("DELETE", "/shops/" + noor.id, h)).statusCode, 404);
  assert.equal((await call("GET", "/shops", h)).json().counts.total, 5);
});
