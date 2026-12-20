import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";

const ROWS = [
  { name: "Dr Ali", speciality: "ENT", fee: 1500, phone: "0300 1234567", city: "Lahore" },
  { name: "Dr Sara", speciality: "Skin", fee: 2000, phone: "0301 7654321", city: "Karachi" },
];
const MAP = { title: "name", line1: "speciality", line2: "city", price: "fee", phone: "phone" };

async function setup() {
  const mem = await memoryStore([await owner({ id: "a".repeat(24) })]);
  const sh = memoryShops([{ name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", status: "live" }]);
  const ds = memoryDatasets();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops: sh.store, site: memorySite().store, datasets: ds.store },
  );
  const token = "t-" + "a".repeat(30);
  mem.sessions.set(sha(token), { userId: "a".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const h = { authorization: "Bearer " + token };
  const call = (method, url, payload) => app.inject({ method, url, headers: h, payload });
  return { app, call, shopId: [...sh.shops.values()][0].id };
}

const make = (call, over = {}) => call("POST", "/datasets", { name: "Doctors", layout: "custom", map: MAP, rows: ROWS, ...over });

test("custom format: saved with its options, default is a plain list", async () => {
  const { app, call } = await setup();
  const a = await make(call, { options: { view: "grid", button: "Book" } });
  assert.equal(a.statusCode, 201);
  assert.equal(a.json().dataset.layout, "custom");
  assert.deepEqual(a.json().dataset.options, { view: "grid", button: "Book" });
  const b = await make(call);
  assert.deepEqual(b.json().dataset.options, { view: "list" });
  const one = await call("GET", "/datasets/" + a.json().dataset.id);
  assert.deepEqual(one.json().dataset.options, { view: "grid", button: "Book" });
  await app.close();
});

test("custom format: bad slot, bad view and options on other formats are refused", async () => {
  const { app, call } = await setup();
  assert.equal((await make(call, { map: { nonsense: "name" } })).statusCode, 400);
  assert.equal((await make(call, { map: { title: "missing" } })).statusCode, 400);
  assert.equal((await make(call, { options: { view: "carousel" } })).statusCode, 400);
  assert.equal((await make(call, { options: { view: "grid", extra: 1 } })).statusCode, 400);
  const store = await make(call, { layout: "store", map: { name: "name" }, options: { view: "grid" } });
  assert.equal(store.statusCode, 400);
  const plain = await make(call, { layout: "store", map: { name: "name" } });
  assert.equal(plain.statusCode, 201);
  assert.equal(plain.json().dataset.options, null);
  await app.close();
});

test("custom format: options can be edited on a draft, and leaving the format clears them", async () => {
  const { app, call } = await setup();
  const id = (await make(call)).json().dataset.id;
  const up = await call("PATCH", "/datasets/" + id, { options: { view: "table" } });
  assert.equal(up.statusCode, 200);
  assert.deepEqual(up.json().dataset.options, { view: "table" });
  const away = await call("PATCH", "/datasets/" + id, { layout: "services", map: { name: "name", phone: "phone" } });
  assert.equal(away.statusCode, 200);
  assert.equal(away.json().dataset.options, null);
  assert.equal((await call("PATCH", "/datasets/" + id, { options: { view: "grid" } })).statusCode, 400);
  const back = await call("PATCH", "/datasets/" + id, { layout: "custom", map: MAP });
  assert.deepEqual(back.json().dataset.options, { view: "list" });
  await app.close();
});

test("public data of a published custom set carries its options", async () => {
  const { app, call, shopId } = await setup();
  const id = (await make(call, { options: { view: "grid", button: "Book" } })).json().dataset.id;
  await call("PATCH", "/shops/" + shopId, { datasetId: id });
  await call("POST", "/publish", { scopes: ["datasets"] });
  const res = await app.inject({ method: "GET", url: "/public/shops/ali-traders/data" });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().dataset.layout, "custom");
  assert.deepEqual(res.json().dataset.options, { view: "grid", button: "Book" });
  await app.close();
});
