import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

const ROWS = [{ name: "Phone", price: 100 }, { name: "Case", price: 5 }];

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
  ]);
  const deps = { shops: memoryShops(), datasets: memoryDatasets(), downloads: memoryDownloads(), files: memoryFiles(), site: memorySite() };
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops: deps.shops.store, datasets: deps.datasets.store, downloads: deps.downloads.store, files: deps.files.store, media: memoryMedia().store, site: deps.site.store },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const editor = { authorization: "Bearer " + token };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, editor };
}

test("public shop: only live shops are shown, everything else is 404", async () => {
  const { app, call, editor } = await setup();
  const made = (await call("POST", "/shops", editor, { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders" })).json().shop;
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "pending shop");
  assert.equal((await call("GET", "/public/shops/nobody")).statusCode, 404);
  await call("PATCH", "/shops/" + made.id, editor, { status: "live" });
  const res = await call("GET", "/public/shops/ALI-traders");
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["cache-control"], /max-age=30/);
  assert.deepEqual(res.json().shop, { id: made.id, name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", icon: null, hasData: false });
  await call("PATCH", "/shops/" + made.id, editor, { status: "paused" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "paused shop");
  assert.equal((await call("GET", "/public/shops/a_b")).statusCode, 400, "bad subdomain text");
  await app.close();
});

test("public shop data: only published data of a live shop", async () => {
  const { app, call, editor } = await setup();
  const shop = (await call("POST", "/shops", editor, { name: "Noor", sub: "noor-store" })).json().shop;
  await call("PATCH", "/shops/" + shop.id, editor, { status: "live" });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "no data set yet");
  const ds = (await call("POST", "/datasets", editor, { name: "Phones", layout: "store", map: { name: "name", price: "price" }, rows: ROWS })).json().dataset;
  await call("PATCH", "/shops/" + shop.id, editor, { datasetId: ds.id });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "draft data is never public");
  assert.equal((await call("GET", "/public/shops/noor-store")).json().shop.hasData, true);
  await call("POST", "/publish", editor, { scopes: ["datasets"] });
  const res = await call("GET", "/public/shops/noor-store/data");
  assert.equal(res.statusCode, 200);
  const d = res.json().dataset;
  assert.equal(d.layout, "store");
  assert.deepEqual(d.map, { name: "name", price: "price" });
  assert.deepEqual(d.rows, ROWS);
  assert.equal(d.records, 2);
  assert.ok(d.publishedAt);
  await call("PATCH", "/shops/" + shop.id, editor, { status: "pending" });
  assert.equal((await call("GET", "/public/shops/noor-store/data")).statusCode, 404, "shop not live");
  await app.close();
});

test("public downloads: live and on only; file and link; Feature Toggles can hide the page", async () => {
  const { app, call, editor } = await setup();
  assert.deepEqual((await call("GET", "/public/downloads")).json(), { items: [], count: 0 });
  const file = (await call("POST", "/downloads", editor, { title: "Windows app", version: "1.2", source: "file" })).json().download;
  await call("PUT", "/downloads/" + file.id + "/file", { ...editor, "content-type": "application/octet-stream", "x-file-name": "setup.exe" }, Buffer.from("MZ-binary"));
  await call("POST", "/downloads", editor, { title: "Android app", version: "2.0", source: "link", url: "https://play.example.com/app" });
  assert.equal((await call("GET", "/public/downloads")).json().count, 0, "drafts are not public");
  assert.equal((await call("GET", "/public/downloads/" + file.id + "/file")).statusCode, 404, "draft file is not public");
  await call("POST", "/publish", editor, { scopes: ["downloads"] });
  const list = (await call("GET", "/public/downloads")).json();
  assert.equal(list.count, 2);
  const win = list.items.find((i) => i.title === "Windows app");
  const and = list.items.find((i) => i.title === "Android app");
  assert.equal(win.url, "/public/downloads/" + file.id + "/file");
  assert.equal(win.platform, "windows");
  assert.equal(win.size, 9);
  assert.equal(and.url, "https://play.example.com/app");
  assert.equal(and.size, 0);
  const dl = await call("GET", win.url);
  assert.equal(dl.statusCode, 200);
  assert.equal(dl.body, "MZ-binary");
  assert.match(dl.headers["content-disposition"], /^attachment; filename\*=UTF-8''setup\.exe$/);
  assert.equal(dl.headers["x-content-type-options"], "nosniff");
  // switched off: gone from the list and the file is refused
  await call("PATCH", "/downloads/" + file.id, editor, { active: false });
  assert.equal((await call("GET", "/public/downloads")).json().count, 1);
  assert.equal((await call("GET", win.url)).statusCode, 404);
  await call("PATCH", "/downloads/" + file.id, editor, { active: true });
  await call("PUT", "/features/draft", editor, { features: { downloads: false } });
  await call("POST", "/publish", editor, { scopes: ["features"] });
  assert.equal((await call("GET", "/public/downloads")).json().count, 0, "page switched off in Feature Toggles");
  assert.equal((await call("GET", win.url)).statusCode, 404);
  assert.equal((await call("GET", "/public/downloads/nothex/file")).statusCode, 400);
  await app.close();
});