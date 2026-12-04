import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const sh = memoryShops([
    { name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", status: "live" },
    { name: "Noor General Store", city: "Islamabad", sub: "noor-general", status: "live" },
    { name: "City Pharmacy", city: "Karachi", sub: "city-pharmacy", status: "pending" },
    { name: "Al-Madina Mart", city: "", sub: "al-madina-mart", status: "paused" },
  ]);
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, shops: sh.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, sh, call, owner: as("a".repeat(24)), editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("shops: sign-in needed; Viewer reads only", async () => {
  const { app, call, viewer, editor } = await setup();
  assert.equal((await call("GET", "/shops")).statusCode, 401);
  assert.equal((await call("GET", "/shops", viewer)).statusCode, 200);
  assert.equal((await call("POST", "/shops", {}, { nonsense: 1 })).statusCode, 401, "401 before 400");
  assert.equal((await call("POST", "/shops", viewer, { name: "New Shop", sub: "new-shop" })).statusCode, 403);
  assert.equal((await call("PATCH", "/shops/" + "d".repeat(24), viewer, { status: "live" })).statusCode, 403);
  assert.equal((await call("DELETE", "/shops/" + "d".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("POST", "/shops", editor, { name: "New Shop", sub: "new-shop" })).statusCode, 201);
  await app.close();
});

test("shops list: counts, pages, search, filter, sort, bad input", async () => {
  const { app, call, viewer } = await setup();
  const all = (await call("GET", "/shops?sort=name", viewer)).json();
  assert.equal(all.total, 4);
  assert.deepEqual(all.counts, { total: 4, live: 2, pending: 1, paused: 1 });
  assert.equal(all.items[0].name, "Al-Madina Mart");
  assert.equal(all.items[0].city, "-", "empty city shows as -");
  assert.match(all.items[0].created, /^\d{2} \w{3} \d{4}$/);
  const live = (await call("GET", "/shops?status=live", viewer)).json();
  assert.equal(live.total, 2);
  assert.equal(live.counts.total, 4, "counts ignore the filter");
  assert.equal((await call("GET", "/shops?search=karachi", viewer)).json().total, 1);
  const p = (await call("GET", "/shops?limit=3&page=2&sort=sub", viewer)).json();
  assert.equal(p.items.length, 1);
  assert.equal(p.pages, 2);
  assert.equal((await call("GET", "/shops?limit=101", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/shops?sort=icon", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/shops?status=gone", viewer)).statusCode, 400);
  await app.close();
});

test("shop create: rules, reserved names, duplicates, icon check", async () => {
  const { app, call, editor } = await setup();
  const post = (b) => call("POST", "/shops", editor, b);
  const ok = await post({ name: "  Khan Mobile  ", city: "Peshawar", sub: " Khan-Mobile ", icon: PNG });
  assert.equal(ok.statusCode, 201);
  const s = ok.json().shop;
  assert.equal(s.status, "pending");
  assert.equal(s.sub, "khan-mobile");
  assert.equal(s.name, "Khan Mobile");
  assert.equal(s.icon, PNG);
  assert.equal((await post({ name: "Other", sub: "khan-mobile" })).statusCode, 409);
  assert.equal((await post({ name: "Other", sub: "ab" })).json().error, "Subdomain must be at least 3 characters.");
  assert.equal((await post({ name: "Other", sub: "-bad-" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "Has Space" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "admin" })).json().error, "This name is reserved. Choose another.");
  assert.equal((await post({ name: "x", sub: "fine-sub" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", icon: "javascript:alert(1)" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", icon: "data:image/svg+xml;base64,AAAA" })).statusCode, 400);
  assert.equal((await post({ name: "Other", sub: "fine-sub", extra: 1 })).statusCode, 400);
  const dash = await post({ name: "Dash City", sub: "dash-city", city: "-" });
  assert.equal(dash.json().shop.city, "-");
  await app.close();
});

test("shop update: status, rename, icon on/off, dataset, duplicate sub, 404", async () => {
  const { app, call, editor, sh } = await setup();
  const id = [...sh.shops.values()].find((x) => x.sub === "city-pharmacy").id;
  const patch = (b, i = id) => call("PATCH", "/shops/" + i, editor, b);
  assert.equal((await patch({ status: "live" })).json().shop.status, "live");
  assert.equal((await patch({ name: "City Pharmacy 2", city: "Lahore", sub: "city-pharmacy-2" })).json().shop.sub, "city-pharmacy-2");
  assert.equal((await patch({ icon: PNG })).json().shop.icon, PNG);
  assert.equal((await patch({ icon: null })).json().shop.icon, undefined, "icon removed");
  assert.equal((await patch({ datasetId: "ds1" })).json().shop.datasetId, "ds1");
  assert.equal((await patch({ datasetId: null })).json().shop.datasetId, null);
  assert.equal((await patch({ sub: "ali-traders" })).statusCode, 409);
  assert.equal((await patch({ sub: "city-pharmacy-2" })).statusCode, 200, "keeping its own sub is fine");
  assert.equal((await patch({ status: "gone" })).statusCode, 400);
  assert.equal((await patch({})).statusCode, 400);
  assert.equal((await patch({ name: " " })).statusCode, 400);
  assert.equal((await patch({ name: "Ghost" }, "9".repeat(24))).statusCode, 404);
  assert.equal((await patch({ name: "Ghost" }, "bad-id")).statusCode, 400);
  await app.close();
});

test("shop check-sub, get one, delete", async () => {
  const { app, call, editor, viewer, sh } = await setup();
  const q = (qs) => call("GET", "/shops/check-sub?" + qs, viewer).then((r) => r.json());
  assert.deepEqual(await q("sub=brand-new"), { ok: true, error: "" });
  assert.equal((await q("sub=ali-traders")).ok, false);
  assert.equal((await q("sub=ALI-TRADERS")).error, "This subdomain is already taken.");
  assert.equal((await q("sub=www")).ok, false);
  const id = [...sh.shops.values()].find((x) => x.sub === "ali-traders").id;
  assert.equal((await q("sub=ali-traders&exceptId=" + id)).ok, true, "own subdomain is fine while editing");
  assert.equal((await call("GET", "/shops/" + id, viewer)).json().shop.name, "Ali Traders");
  assert.equal((await call("GET", "/shops/" + "9".repeat(24), viewer)).statusCode, 404);
  assert.equal((await call("DELETE", "/shops/" + id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/shops/" + id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/shops", viewer)).json().counts.total, 3);
  await app.close();
});
