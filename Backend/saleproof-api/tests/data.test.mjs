import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";

const ROWS = [
  { name: "Galaxy A15", price: 52000, stock: 14, category: "Smartphone" },
  { name: "Redmi Note 13", price: 48500, stock: 22, category: "Smartphone" },
  { name: "Earbuds Pro", price: 4200, stock: 40, category: "Audio" },
];
const MAP = { name: "name", price: "price", image: "", category: "category", stock: "stock" };
const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const sh = memoryShops([{ name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", status: "live" }]);
  const ds = memoryDatasets();
  const site = memorySite();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops: sh.store, site: site.store, datasets: ds.store },
  );
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const shopId = [...sh.shops.values()][0].id;
  return { app, ds, call, shopId, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

const make = (call, h, over = {}) => call("POST", "/datasets", h, { name: "Phone store", layout: "store", map: MAP, rows: ROWS, ...over });

test("datasets: sign-in needed; Viewer reads only", async () => {
  const { app, call, viewer, editor } = await setup();
  assert.equal((await call("GET", "/datasets")).statusCode, 401);
  assert.equal((await call("GET", "/datasets", viewer)).statusCode, 200);
  assert.equal((await call("POST", "/datasets", {}, { nonsense: 1 })).statusCode, 401, "401 before 400");
  assert.equal((await make(call, viewer)).statusCode, 403);
  assert.equal((await call("PATCH", "/datasets/" + "e".repeat(24), viewer, { name: "Nope" })).statusCode, 403);
  assert.equal((await call("DELETE", "/datasets/" + "e".repeat(24), viewer)).statusCode, 403);
  assert.equal((await make(call, editor)).statusCode, 201);
  await app.close();
});

test("dataset create: starts as draft, counts fields, checks the match and the input", async () => {
  const { app, call, editor } = await setup();
  const ok = await make(call, editor, { name: "  Phone store  " });
  assert.equal(ok.statusCode, 201);
  const d = ok.json().dataset;
  assert.equal(d.name, "Phone store");
  assert.equal(d.published, false);
  assert.equal(d.records, 3);
  assert.equal(d.fields, 4);
  assert.equal(d.shops, 0);
  assert.match(d.created, /^\d{2} \w{3} \d{4}$/);
  assert.deepEqual((await make(call, editor, { map: undefined })).json().dataset.map, {}, "map is optional");
  assert.equal((await make(call, editor, { name: "x" })).statusCode, 400);
  assert.equal((await make(call, editor, { name: " x " })).json().error, "Enter a name for this data.");
  assert.equal((await make(call, editor, { layout: "nope" })).statusCode, 400);
  assert.equal((await make(call, editor, { rows: [] })).statusCode, 400);
  assert.equal((await make(call, editor, { rows: [{}] })).statusCode, 400, "records without any field");
  assert.equal((await make(call, editor, { rows: ["text"] })).statusCode, 400);
  assert.equal((await make(call, editor, { extra: 1 })).statusCode, 400);
  assert.match((await make(call, editor, { map: { colour: "name" } })).json().error, /not a field of the store format/);
  assert.match((await make(call, editor, { map: { name: "missing" } })).json().error, /not in the data/);
  assert.equal((await make(call, editor, { layout: "table", map: {} })).statusCode, 201, "table has no slots");
  assert.equal((await make(call, editor, { rows: Array.from({ length: 2001 }, () => ({ a: 1 })) })).statusCode, 400);
  const dotted = await make(call, editor, { rows: [{ "price.pkr": 1, $x: 2, "": 3 }], map: {}, layout: "table" });
  assert.equal(dotted.statusCode, 201, "odd column names are fine");
  await app.close();
});

test("datasets list: stats, pages, search, filters, sort, bad input", async () => {
  const { app, call, viewer, editor } = await setup();
  await make(call, editor, { name: "Phone store" });
  await make(call, editor, { name: "Jobs board", layout: "jobs", map: {}, rows: [{ title: "Dev" }] });
  await make(call, editor, { name: "Cars", layout: "table", map: {}, rows: [{ a: 1 }, { a: 2 }] });
  const all = (await call("GET", "/datasets?sort=name", viewer)).json();
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, published: 0, drafts: 3, records: 6, formats: 3 });
  assert.deepEqual(all.items.map((x) => x.name), ["Cars", "Jobs board", "Phone store"]);
  assert.equal(all.items[0].rows, undefined, "the list does not carry the records");
  assert.equal((await call("GET", "/datasets?layout=jobs", viewer)).json().total, 1);
  assert.equal((await call("GET", "/datasets?status=published", viewer)).json().total, 0);
  assert.equal((await call("GET", "/datasets?status=draft", viewer)).json().stats.total, 3, "stats ignore the filter");
  assert.equal((await call("GET", "/datasets?search=PHONE", viewer)).json().total, 1);
  assert.equal((await call("GET", "/datasets?sort=-records", viewer)).json().items[0].name, "Phone store");
  const p = (await call("GET", "/datasets?limit=2&page=2&sort=name", viewer)).json();
  assert.equal(p.items.length, 1);
  assert.equal(p.pages, 2);
  assert.equal((await call("GET", "/datasets?limit=101", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/datasets?sort=rows", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/datasets?layout=nope", viewer)).statusCode, 400);
  await app.close();
});

test("dataset get one, update draft, published data is locked", async () => {
  const { app, call, viewer, editor } = await setup();
  const id = (await make(call, editor)).json().dataset.id;
  const one = (await call("GET", "/datasets/" + id, viewer)).json().dataset;
  assert.equal(one.rows.length, 3);
  assert.equal(one.rows[0].name, "Galaxy A15");
  assert.equal((await call("GET", "/datasets/" + "9".repeat(24), viewer)).statusCode, 404);
  assert.equal((await call("GET", "/datasets/bad-id", viewer)).statusCode, 400);
  const patch = (b, i = id) => call("PATCH", "/datasets/" + i, editor, b);
  assert.equal((await patch({ name: "Phones" })).json().dataset.name, "Phones");
  assert.equal((await patch({ map: { name: "name", price: "stock" } })).json().dataset.map.price, "stock");
  assert.equal((await patch({ layout: "menu" })).statusCode, 400, "a new format needs a new match");
  assert.equal((await patch({ layout: "menu", map: { name: "name", price: "price" } })).json().dataset.layout, "menu");
  assert.match((await patch({ map: { beds: "name" } })).json().error, /not a field of the menu format/);
  assert.equal((await patch({ name: " " })).statusCode, 400);
  assert.equal((await patch({})).statusCode, 400);
  assert.equal((await patch({ name: "Ghost" }, "9".repeat(24))).statusCode, 404);
  assert.equal((await call("POST", "/publish", editor)).statusCode, 200);
  assert.equal((await patch({ name: "Late" })).statusCode, 409);
  assert.equal((await call("GET", "/datasets/" + id, viewer)).json().dataset.published, true);
  await app.close();
});

test("dataset delete is refused while a shop uses it; shop can only pick a real data set", async () => {
  const { app, call, editor, viewer, shopId } = await setup();
  const id = (await make(call, editor)).json().dataset.id;
  const setShop = (datasetId) => call("PATCH", "/shops/" + shopId, editor, { datasetId });
  assert.equal((await setShop("e".repeat(23) + "9")).statusCode, 400, "no such data set");
  assert.equal((await setShop("ds1")).statusCode, 400);
  assert.equal((await setShop(id)).json().shop.datasetId, id);
  assert.equal((await call("GET", "/datasets", viewer)).json().items[0].shops, 1);
  assert.equal((await call("GET", "/datasets/" + id, viewer)).json().dataset.shops, 1);
  const refused = await call("DELETE", "/datasets/" + id, editor);
  assert.equal(refused.statusCode, 409);
  assert.match(refused.json().error, /used by 1 shop\./);
  assert.equal((await setShop(null)).json().shop.datasetId, null);
  assert.equal((await call("DELETE", "/datasets/" + id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/datasets/" + id, editor)).statusCode, 404);
  await app.close();
});

test("publish center: waiting data sets, publish, scopes, discard keeps used drafts", async () => {
  const { app, call, editor, viewer, shopId, ds } = await setup();
  const a = (await make(call, editor, { name: "Alpha" })).json().dataset.id;
  const b = (await make(call, editor, { name: "Beta" })).json().dataset.id;
  const pending = (await call("GET", "/publish/pending", viewer)).json();
  assert.equal(pending.count, 1);
  assert.deepEqual(pending.items[0], { id: "datasets", title: "2 data sets", meta: "Data Manager - waiting to go live" });
  // a theme draft waits next to it
  await call("PUT", "/theme/draft", editor, THEME);
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 2);
  assert.equal((await call("POST", "/publish", editor, { scopes: ["nope"] })).statusCode, 400);
  // publish only the theme: data sets stay drafts
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["theme"] })).json(), { published: ["theme"] });
  assert.equal(ds.sets.get(a).published, false);
  // discard: Beta is used by a shop, so it stays
  await call("PATCH", "/shops/" + shopId, editor, { datasetId: b });
  const gone = (await call("POST", "/publish/discard", editor, { scopes: ["datasets"] })).json();
  assert.deepEqual(gone, { discarded: ["datasets"], datasetsKept: 1 });
  assert.equal(ds.sets.has(a), false);
  assert.equal(ds.sets.has(b), true);
  // nothing free to discard now: nothing is reported as discarded
  assert.deepEqual((await call("POST", "/publish/discard", editor, { scopes: ["datasets"] })).json(), { discarded: [], datasetsKept: 1 });
  // publish the rest
  assert.deepEqual((await call("POST", "/publish", editor)).json(), { published: ["datasets"] });
  assert.equal(ds.sets.get(b).published, true);
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 0);
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409);
  assert.equal((await call("GET", "/datasets?status=published", viewer)).json().stats.published, 1);
  await app.close();
});