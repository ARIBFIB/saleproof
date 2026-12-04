import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";

const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };
const PNG = "data:image/png;base64,iVBORw0KGgo=";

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
  return { app, site, call, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("site: sign-in needed; Viewer reads only", async () => {
  const { app, call, viewer, editor } = await setup();
  for (const url of ["/content", "/theme", "/publish/pending"]) assert.equal((await call("GET", url)).statusCode, 401);
  for (const url of ["/content", "/theme", "/publish/pending"]) assert.equal((await call("GET", url, viewer)).statusCode, 200);
  assert.equal((await call("PUT", "/content/draft", viewer, { entries: {} })).statusCode, 403);
  assert.equal((await call("PUT", "/theme/draft", viewer, THEME)).statusCode, 403);
  assert.equal((await call("POST", "/publish", viewer)).statusCode, 403);
  assert.equal((await call("POST", "/publish/discard", viewer)).statusCode, 403);
  assert.equal((await call("PUT", "/theme/draft", editor, THEME)).statusCode, 200);
  await app.close();
});

test("content: save draft, keys with dots, publish merges onto live, discard", async () => {
  const { app, call, editor, viewer } = await setup();
  const empty = (await call("GET", "/content", viewer)).json();
  assert.deepEqual(empty, { draft: {}, live: {}, hasDraft: false, liveUpdatedAt: null });
  const put = await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Home", ur: "\u06c1\u0648\u0645" }, "footer.help": { en: "Need help?", ur: "" } } });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json().draft["nav.home"].ur, "\u06c1\u0648\u0645");
  assert.equal(put.json().hasDraft, true);
  assert.deepEqual((await call("GET", "/publish/pending", viewer)).json(), { items: [{ id: "content", title: "2 text changes", meta: "Content Manager - English / Urdu" }], count: 1 });
  assert.equal((await call("POST", "/publish", editor)).json().published[0], "content");
  let c = (await call("GET", "/content", viewer)).json();
  assert.equal(c.live["nav.home"].en, "Home");
  assert.equal(c.hasDraft, false);
  assert.ok(c.liveUpdatedAt);
  await call("PUT", "/content/draft", editor, { entries: { "nav.home": { en: "Start", ur: "x" }, "home.cta": { en: "Shop now", ur: "y" } } });
  await call("POST", "/publish", editor, { scopes: ["content"] });
  c = (await call("GET", "/content", viewer)).json();
  assert.deepEqual(Object.keys(c.live).sort(), ["footer.help", "home.cta", "nav.home"], "earlier live texts are kept");
  assert.equal(c.live["nav.home"].en, "Start");
  await call("PUT", "/content/draft", editor, { entries: { "home.cta": { en: "Buy", ur: "z" } } });
  assert.equal((await call("DELETE", "/content/draft", editor)).json().hasDraft, false);
  assert.equal((await call("GET", "/content", viewer)).json().live["home.cta"].en, "Shop now", "discard leaves live alone");
  assert.equal((await call("PUT", "/content/draft", editor, { entries: {} })).json().hasDraft, false, "empty list = no draft");
  await app.close();
});

test("sign-in is checked before the body: bad body without sign-in is 401", async () => {
  const { app, call } = await setup();
  assert.equal((await call("PUT", "/content/draft", {}, { nonsense: 1 })).statusCode, 401);
  assert.equal((await call("PUT", "/theme/draft", {}, {})).statusCode, 401);
  assert.equal((await call("POST", "/publish", {}, { scopes: ["nope"] })).statusCode, 401);
  await app.close();
});

test("content: bad input is refused", async () => {
  const { app, call, editor } = await setup();
  const put = (entries) => call("PUT", "/content/draft", editor, { entries });
  assert.equal((await put({ "Bad Key": { en: "a", ur: "b" } })).statusCode, 400);
  assert.equal((await put({ "$set": { en: "a", ur: "b" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "a" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "a", ur: "b", x: 1 } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: "x".repeat(2001), ur: "" } })).statusCode, 400);
  assert.equal((await put({ "a.b": { en: { x: 1 }, ur: "" } })).statusCode, 400);
  const many = Object.fromEntries(Array.from({ length: 501 }, (_, i) => ["k.n" + i, { en: "a", ur: "b" }]));
  assert.equal((await put(many)).statusCode, 400);
  assert.equal((await call("PUT", "/content/draft", editor, {})).statusCode, 400);
  await app.close();
});

test("theme: save draft, logo on/off, validation, publish, discard", async () => {
  const { app, call, editor, viewer } = await setup();
  assert.deepEqual((await call("GET", "/theme", viewer)).json(), { draft: null, live: null, hasDraft: false, liveUpdatedAt: null });
  const put = (b) => call("PUT", "/theme/draft", editor, b);
  assert.deepEqual((await put({ ...THEME, primary: "#2196F3", logo: PNG })).json().draft, { ...THEME, primary: "#2196F3", logo: PNG });
  assert.equal((await put(THEME)).json().draft.logo, null, "logo can be removed");
  assert.equal((await put({ ...THEME, primary: "red" })).statusCode, 400);
  assert.equal((await put({ ...THEME, radius: 99 })).statusCode, 400);
  assert.equal((await put({ ...THEME, radius: 1.5 })).statusCode, 400);
  assert.equal((await put({ ...THEME, font: "comic" })).statusCode, 400);
  assert.equal((await put({ ...THEME, mode: "auto" })).statusCode, 400);
  assert.equal((await put({ ...THEME, logo: "javascript:alert(1)" })).statusCode, 400);
  assert.equal((await put({ ...THEME, logo: "data:text/html;base64,AAAA" })).statusCode, 400);
  assert.equal((await put({ ...THEME, extra: 1 })).statusCode, 400);
  assert.equal((await put({ primary: "#fff" })).statusCode, 400);
  assert.equal((await put(THEME)).statusCode, 200);
  assert.equal((await call("POST", "/publish", editor, { scopes: ["theme"] })).statusCode, 200);
  const t = (await call("GET", "/theme", viewer)).json();
  assert.deepEqual(t.live, THEME);
  assert.equal(t.draft, null);
  await put({ ...THEME, mode: "dark" });
  assert.equal((await call("DELETE", "/theme/draft", editor)).json().hasDraft, false);
  assert.deepEqual((await call("GET", "/theme", viewer)).json().live, THEME);
  await app.close();
});

test("publish: nothing waiting, chosen scopes only, discard, conflict, bad scope", async () => {
  const { app, site, call, editor, viewer } = await setup();
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409);
  await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "A", ur: "B" } } });
  await call("PUT", "/theme/draft", editor, THEME);
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 2);
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["theme"] })).json(), { published: ["theme"] });
  assert.equal((await call("GET", "/publish/pending", viewer)).json().items[0].id, "content");
  assert.equal((await call("POST", "/publish", editor, { scopes: ["theme"] })).statusCode, 409, "already published");
  assert.equal((await call("POST", "/publish", editor, { scopes: ["nope"] })).statusCode, 400);
  assert.equal((await call("POST", "/publish", editor, { scopes: [] })).statusCode, 400);
  assert.equal((await call("POST", "/publish", editor, { other: 1 })).statusCode, 400);
  assert.deepEqual((await call("POST", "/publish/discard", editor)).json(), { discarded: ["content"] });
  assert.equal((await call("GET", "/publish/pending", viewer)).json().count, 0);
  // Someone saves a draft between reading and publishing: publish must not overwrite it.
  await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "1", ur: "1" } } });
  const real = site.store.getDoc;
  site.store.getDoc = async (k) => {
    const d = await real(k);
    if (k === "content") await call("PUT", "/content/draft", editor, { entries: { "a.b": { en: "2", ur: "2" } } });
    return d;
  };
  const r = await call("POST", "/publish", editor, { scopes: ["content"] });
  assert.equal(r.statusCode, 409);
  assert.deepEqual(r.json().published, []);
  site.store.getDoc = real;
  assert.equal((await call("GET", "/content", viewer)).json().draft["a.b"].en, "2", "the newer draft is kept");
  await app.close();
});
