// Real database test for data sets. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and deletes it at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { Dataset, ensureDatasetIndexes, mongoDatasetStore } from "../src/data/mongoStore.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { ensureShopIndexes, mongoShopStore } from "../src/shops/mongoStore.ts";
import { ensureSiteIndexes, mongoSiteStore } from "../src/site/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
const ROWS = [
  { name: "Galaxy A15", price: 52000, stock: 14, category: "Smartphone", "price.pkr": 52000, $note: "ok" },
  { name: "Earbuds Pro", price: 4200, stock: 40, category: "Audio", tags: ["a", "b"], extra: { x: 1 } },
];
const MAP = { name: "name", price: "price", category: "category", stock: "stock" };
let app;
let h;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureShopIndexes();
  await ensureSiteIndexes();
  await ensureDatasetIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: pingDb, store: mongoStore, admin: mongoStore, shops: mongoShopStore, site: mongoSiteStore, datasets: mongoDatasetStore },
  );
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  // The connection is always closed, even when cleanup fails. Otherwise the process never exits
  // and the reason for the failure is never printed.
  try {
    await app.close();
    for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  } finally {
    await closeDb();
  }
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

test("database datasets: indexes, round trip keeps odd column names and types", { skip }, async () => {
  const idx = Object.keys(await Dataset.collection.indexInformation());
  assert.ok(idx.includes("published_1_createdAt_-1"));
  assert.ok(idx.includes("layout_1"));
  const r = await call("POST", "/datasets", h, { name: "Phone store", layout: "store", map: MAP, rows: ROWS });
  assert.equal(r.statusCode, 201);
  const id = r.json().dataset.id;
  const one = (await call("GET", "/datasets/" + id, h)).json().dataset;
  assert.deepEqual(one.rows, ROWS);
  assert.equal(one.records, 2);
  assert.equal(one.fields, 8);
  assert.deepEqual(one.map, MAP);
  const raw = await Dataset.findById(id).lean();
  assert.equal(raw.rowsJson, undefined, "records are not loaded unless asked for");
});

test("database datasets: list, filters, stats aggregate, sort, pages, regex safe", { skip }, async () => {
  await call("POST", "/datasets", h, { name: "Jobs board", layout: "jobs", map: {}, rows: [{ title: "Dev" }] });
  await call("POST", "/datasets", h, { name: "Cars (2024)", layout: "table", map: {}, rows: [{ a: 1 }, { a: 2 }, { a: 3 }] });
  const list = async (qs) => (await call("GET", "/datasets" + qs, h)).json();
  const all = await list("");
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, published: 0, drafts: 3, records: 6, formats: 3 });
  assert.equal(all.items[0].name, "Cars (2024)", "newest first by default");
  assert.equal((await list("?layout=jobs")).total, 1);
  assert.equal((await list("?search=CARS")).total, 1);
  assert.equal((await list("?search=.*")).total, 0, "regex characters are plain text");
  assert.equal((await list("?search=(2024)")).total, 1);
  assert.equal((await list("?sort=-records")).items[0].name, "Cars (2024)");
  assert.deepEqual((await list("?sort=name&limit=2")).items.map((x) => x.name), ["Cars (2024)", "Jobs board"]);
  assert.equal((await list("?limit=2&page=2")).items.length, 1);
});

test("database datasets: shop assignment, delete refusal, publish, lock, discard", { skip }, async () => {
  const items = (await call("GET", "/datasets?limit=100", h)).json().items;
  const phones = items.find((x) => x.name === "Phone store");
  const jobs = items.find((x) => x.name === "Jobs board");
  const cars = items.find((x) => x.name === "Cars (2024)");
  const shop = (await call("POST", "/shops", h, { name: "Ali Traders", sub: "ali-traders" })).json().shop;
  assert.equal((await call("PATCH", "/shops/" + shop.id, h, { datasetId: "f".repeat(24) })).statusCode, 400);
  assert.equal((await call("PATCH", "/shops/" + shop.id, h, { datasetId: phones.id })).statusCode, 200);
  assert.equal((await call("GET", "/datasets/" + phones.id, h)).json().dataset.shops, 1);
  assert.equal((await call("GET", "/datasets?sort=name", h)).json().items.filter((x) => x.shops === 1).length, 1);
  assert.equal((await call("DELETE", "/datasets/" + phones.id, h)).statusCode, 409);
  assert.equal((await call("PATCH", "/datasets/" + jobs.id, h, { name: "Jobs 2", map: { title: "title" } })).json().dataset.name, "Jobs 2");
  assert.equal((await call("PATCH", "/datasets/" + jobs.id, h, { map: { title: "nope" } })).statusCode, 400);
  // discard: phones is used by a shop and stays; the others are removed
  const gone = (await call("POST", "/publish/discard", h, { scopes: ["datasets"] })).json();
  assert.deepEqual(gone, { discarded: ["datasets"], datasetsKept: 1 });
  assert.equal(await Dataset.countDocuments(), 1);
  assert.equal((await call("GET", "/datasets/" + cars.id, h)).statusCode, 404);
  // publish, then the data is locked
  assert.equal((await call("GET", "/publish/pending", h)).json().items[0].title, "1 data set");
  assert.deepEqual((await call("POST", "/publish", h)).json(), { published: ["datasets"] });
  const live = (await call("GET", "/datasets", h)).json();
  assert.deepEqual(live.stats, { total: 1, published: 1, drafts: 0, records: 2, formats: 1 });
  assert.ok(live.items[0].publishedAt);
  assert.equal((await call("PATCH", "/datasets/" + phones.id, h, { name: "Late" })).statusCode, 409);
  assert.equal((await call("POST", "/publish", h)).statusCode, 409);
  // free the shop, then delete
  await call("PATCH", "/shops/" + shop.id, h, { datasetId: null });
  assert.equal((await call("DELETE", "/datasets/" + phones.id, h)).statusCode, 204);
  assert.equal(await Dataset.countDocuments(), 0);
});