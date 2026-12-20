import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { createPublicCache } from "../src/http/cache.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

test("cache: seconds 0 means no cache at all", async () => {
  const c = createPublicCache({ seconds: 0 });
  let n = 0;
  await c.get("k", async () => ++n);
  await c.get("k", async () => ++n);
  assert.equal(n, 2);
  assert.equal(c.size(), 0);
});

test("cache: an answer is reused until its time is up", async () => {
  let t = 1000;
  const c = createPublicCache({ seconds: 10, now: () => t });
  let n = 0;
  assert.equal(await c.get("k", async () => ++n), 1);
  t += 9000;
  assert.equal(await c.get("k", async () => ++n), 1, "still fresh");
  t += 2000;
  assert.equal(await c.get("k", async () => ++n), 2, "expired, read again");
});

test("cache: a missing thing (null) is kept too, an error is not", async () => {
  const c = createPublicCache({ seconds: 10 });
  let n = 0;
  assert.equal(await c.get("none", async () => (n++, null)), null);
  assert.equal(await c.get("none", async () => (n++, null)), null);
  assert.equal(n, 1);
  await assert.rejects(c.get("bad", async () => { throw new Error("db down"); }), /db down/);
  assert.equal(await c.get("bad", async () => "ok"), "ok");
});

test("cache: visitors at the same moment share one read", async () => {
  const c = createPublicCache({ seconds: 10 });
  let n = 0;
  const slow = async () => { n++; await new Promise((r) => setTimeout(r, 30)); return "v"; };
  const all = await Promise.all([c.get("k", slow), c.get("k", slow), c.get("k", slow)]);
  assert.deepEqual(all, ["v", "v", "v"]);
  assert.equal(n, 1);
});

test("cache: clear() empties it, and a read that started before the clear is not kept", async () => {
  const c = createPublicCache({ seconds: 10 });
  await c.get("a", async () => 1);
  assert.equal(c.size(), 1);
  c.clear();
  assert.equal(c.size(), 0);
  let release = () => {};
  const gate = new Promise((r) => { release = r; });
  const old = c.get("k", async () => { await gate; return "old"; });
  c.clear();
  release();
  assert.equal(await old, "old");
  assert.equal(await c.get("k", async () => "new"), "new", "the old answer was not stored");
});

test("cache: the oldest entries go first when it is full", async () => {
  const c = createPublicCache({ seconds: 10, max: 2 });
  await c.get("a", async () => 1);
  await c.get("b", async () => 2);
  await c.get("a", async () => 99); // a is used again, so b is now the oldest
  await c.get("c", async () => 3);
  assert.equal(c.size(), 2);
  assert.equal(await c.get("a", async () => 100), 1, "a stayed");
  assert.equal(await c.get("b", async () => 200), 200, "b was dropped");
});

async function setup(seconds) {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([await owner({ id: "a".repeat(24) }), { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash }]);
  const deps = { shops: memoryShops(), datasets: memoryDatasets(), downloads: memoryDownloads(), files: memoryFiles(), site: memorySite() };
  const calls = { getDoc: 0, findShopBySub: 0 };
  const site = { ...deps.site.store, getDoc: async (k) => { calls.getDoc++; return deps.site.store.getDoc(k); } };
  const shops = { ...deps.shops.store, findShopBySub: async (s) => { calls.findShopBySub++; return deps.shops.store.findShopBySub(s); } };
  const extra = seconds === undefined ? {} : { publicCacheSeconds: seconds };
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, shops, datasets: deps.datasets.store, downloads: deps.downloads.store, files: deps.files.store, media: memoryMedia().store, site, ...extra },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const editor = { authorization: "Bearer " + token };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, editor, calls };
}

test("public site: read once for many visitors, a publish shows at once", async () => {
  const { app, call, editor, calls } = await setup(60);
  for (let i = 0; i < 3; i++) assert.equal((await call("GET", "/public/site")).statusCode, 200);
  assert.equal(calls.getDoc, 4, "content, theme, features and ads were read once, not three times");
  await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Home", ur: "x" } } });
  await call("POST", "/publish", editor);
  const body = (await call("GET", "/public/site")).json();
  assert.equal(body.content["nav.home"].en, "Home", "the cache was emptied by the publish");
  await app.close();
});

test("public shop: a change shows at once, also for a shop that was missing", async () => {
  const { app, call, editor, calls } = await setup(60);
  const made = (await call("POST", "/shops", editor, { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders" })).json().shop;
  const before = calls.findShopBySub;
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404);
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404);
  assert.equal(calls.findShopBySub - before, 1, "the second 404 came from memory");
  await call("PATCH", "/shops/" + made.id, editor, { status: "live" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 200, "going live shows at once");
  await call("PATCH", "/shops/" + made.id, editor, { status: "paused" });
  assert.equal((await call("GET", "/public/shops/ali-traders")).statusCode, 404, "pausing shows at once");
  await app.close();
});

test("a refused change (400) does not empty the cache; without the setting there is no cache", async () => {
  const { app, call, editor, calls } = await setup(60);
  await call("GET", "/public/site");
  const first = calls.getDoc;
  assert.equal((await call("POST", "/shops", editor, { name: "" })).statusCode, 400);
  await call("GET", "/public/site");
  assert.equal(calls.getDoc, first, "still cached after a refused change");
  await app.close();

  const off = await setup();
  await off.call("GET", "/public/site");
  await off.call("GET", "/public/site");
  assert.equal(off.calls.getDoc, 8, "default: every visit reads the database");
  await off.app.close();
});