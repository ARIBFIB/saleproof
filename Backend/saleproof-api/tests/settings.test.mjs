import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { adsFor } from "../src/site/publicRoutes.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";

const AD = { id: "ad1", title: "Eid sale", text: "Up to 30% off", image: "", link: "https://example.com/eid", slot: "top", target: [], start: "", end: "", active: true, created: "01 Dec 2026" };

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const site = memorySite();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, site: site.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("features: defaults, draft keeps only changes, publish, discard", async () => {
  const { app, call, editor, viewer } = await setup();
  assert.equal((await call("GET", "/features")).statusCode, 401);
  const first = (await call("GET", "/features", viewer)).json();
  assert.equal(first.live.udhaar, true);
  assert.equal(first.live.barcode, false);
  assert.equal(first.hasDraft, false);
  assert.equal((await call("PUT", "/features/draft", viewer, { features: { barcode: true } })).statusCode, 403);
  const put = await call("PUT", "/features/draft", editor, { features: { barcode: true, udhaar: true } });
  assert.equal(put.statusCode, 200);
  assert.deepEqual(put.json().draft, { barcode: true }, "udhaar is already on, so it is not a change");
  assert.deepEqual((await call("GET", "/publish/pending", viewer)).json().items, [{ id: "features", title: "1 feature change", meta: "Feature Toggles - switched on / off" }]);
  assert.equal((await call("PUT", "/features/draft", editor, { features: { barcode: false } })).json().hasDraft, false, "back to live = no draft");
  await call("PUT", "/features/draft", editor, { features: { barcode: true, ordering: true } });
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["features"] })).json(), { published: ["features"] });
  const live = (await call("GET", "/features", viewer)).json();
  assert.equal(live.live.barcode, true);
  assert.equal(live.live.ordering, true);
  assert.equal(live.live.thermal, true, "other values keep their default");
  await call("PUT", "/features/draft", editor, { features: { pwa: true } });
  assert.equal((await call("DELETE", "/features/draft", editor)).json().hasDraft, false);
  assert.equal((await call("GET", "/features", viewer)).json().live.pwa, false);
  await app.close();
});

test("features: unknown key or non-boolean is refused", async () => {
  const { app, call, editor } = await setup();
  assert.equal((await call("PUT", "/features/draft", editor, { features: { teleport: true } })).statusCode, 400);
  assert.equal((await call("PUT", "/features/draft", editor, { features: { barcode: "yes" } })).statusCode, 400);
  assert.equal((await call("PUT", "/features/draft", editor, {})).statusCode, 400);
  assert.equal((await call("PUT", "/features/draft", {}, { nonsense: 1 })).statusCode, 401, "sign-in is checked first");
  await app.close();
});

test("ads: save list as draft, publish, edit, remove all", async () => {
  const { app, call, editor, viewer } = await setup();
  assert.deepEqual((await call("GET", "/ads", viewer)).json(), { draft: null, live: [], hasDraft: false, liveUpdatedAt: null });
  assert.equal((await call("PUT", "/ads/draft", viewer, { ads: [AD] })).statusCode, 403);
  assert.equal((await call("PUT", "/ads/draft", editor, { ads: [] })).json().hasDraft, false, "empty list equals live");
  const put = await call("PUT", "/ads/draft", editor, { ads: [AD] });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json().draft[0].title, "Eid sale");
  assert.deepEqual((await call("GET", "/publish/pending", viewer)).json().items, [{ id: "ads", title: "1 ad updated", meta: "Ads Manager - banners and schedules" }]);
  await call("POST", "/publish", editor);
  assert.equal((await call("GET", "/ads", viewer)).json().live.length, 1);
  assert.equal((await call("PUT", "/ads/draft", editor, { ads: [AD] })).json().hasDraft, false, "same as live = no draft");
  const gone = await call("PUT", "/ads/draft", editor, { ads: [] });
  assert.equal(gone.json().hasDraft, true, "removing the last ad is a change");
  assert.equal((await call("GET", "/publish/pending", viewer)).json().items[0].title, "All ads removed");
  await call("POST", "/publish/discard", editor);
  assert.equal((await call("GET", "/ads", viewer)).json().live.length, 1);
  await call("PUT", "/ads/draft", editor, { ads: [AD, { ...AD, id: "ad2", slot: "detail", image: "data:image/png;base64,iVBORw0KGgo=" }] });
  assert.equal((await call("DELETE", "/ads/draft", editor)).json().hasDraft, false);
  await app.close();
});

test("ads: bad input is refused", async () => {
  const { app, call, editor } = await setup();
  const put = (ad) => call("PUT", "/ads/draft", editor, { ads: [{ ...AD, ...ad }] });
  assert.equal((await put({ title: "ab" })).statusCode, 400);
  assert.equal((await put({ link: "javascript:alert(1)" })).statusCode, 400);
  assert.equal((await put({ image: "data:text/html;base64,PGI+" })).statusCode, 400);
  assert.equal((await put({ slot: "sidebar" })).statusCode, 400);
  assert.equal((await put({ id: "a b" })).statusCode, 400);
  assert.equal((await put({ start: "2026-12-10", end: "2026-12-01" })).statusCode, 400);
  assert.equal((await put({ start: "2026-02-30" })).statusCode, 400, "not a real day");
  assert.equal((await put({ extra: 1 })).statusCode, 400);
  assert.equal((await call("PUT", "/ads/draft", editor, { ads: [AD, AD] })).statusCode, 400, "same id twice");
  await app.close();
});

test("public site: only live values, ads filtered by day, shop and feature switch", async () => {
  const { app, call, editor } = await setup();
  const empty = (await call("GET", "/public/site")).json();
  assert.deepEqual(empty.content, {});
  assert.equal(empty.theme, null);
  assert.equal(empty.features.udhaar, true);
  assert.deepEqual(empty.ads, []);
  assert.equal(empty.updatedAt, null);
  await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Home", ur: "x" } } });
  await call("PUT", "/ads/draft", editor, { ads: [{ ...AD, slot: "detail" }] });
  assert.deepEqual((await call("GET", "/public/site")).json().content, {}, "drafts are never public");
  assert.deepEqual((await call("GET", "/public/site")).json().ads, []);
  await call("POST", "/publish", editor);
  const res = await call("GET", "/public/site");
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["cache-control"], /max-age=30/);
  const body = res.json();
  assert.equal(body.content["nav.home"].en, "Home");
  assert.deepEqual(Object.keys(body.ads[0]).sort(), ["id", "image", "link", "slot", "text", "title"], "no targets or dates leak");
  assert.ok(body.updatedAt);
  // top banner is live but its feature switch (ad-top) is off by default
  await call("PUT", "/ads/draft", editor, { ads: [AD, { ...AD, id: "ad2", slot: "detail" }] });
  await call("POST", "/publish", editor);
  assert.deepEqual((await call("GET", "/public/site")).json().ads.map((a) => a.id), ["ad2"]);
  await call("PUT", "/features/draft", editor, { features: { "ad-top": true } });
  await call("POST", "/publish", editor);
  assert.deepEqual((await call("GET", "/public/site")).json().ads.map((a) => a.id).sort(), ["ad1", "ad2"]);
  assert.equal((await call("GET", "/public/site?shop=bad%20id")).statusCode, 400);
  await app.close();
});

test("adsFor: pause, dates and shop targets", () => {
  const base = { ...AD };
  const day = "2026-12-05";
  assert.equal(adsFor([{ ...base, active: false }], undefined, day).length, 0);
  assert.equal(adsFor([{ ...base, start: "2026-12-06" }], undefined, day).length, 0, "not started");
  assert.equal(adsFor([{ ...base, end: "2026-12-04" }], undefined, day).length, 0, "ended");
  assert.equal(adsFor([{ ...base, start: day, end: day }], undefined, day).length, 1, "both ends count");
  assert.equal(adsFor([{ ...base, target: ["s1"] }], undefined, day).length, 0, "targeted ad needs a shop");
  assert.equal(adsFor([{ ...base, target: ["s1"] }], "s2", day).length, 0);
  assert.equal(adsFor([{ ...base, target: ["s1"] }], "s1", day).length, 1);
  assert.equal(adsFor(null, "s1", day).length, 0);
});