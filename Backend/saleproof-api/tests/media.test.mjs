import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const md = memoryMedia();
  const dl = memoryDownloads();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, media: md.store, downloads: dl.store, files: fm.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const up = (h, name, body, type = "image/png", extra = {}) =>
    app.inject({ method: "POST", url: "/media", headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type, ...extra }, payload: body });
  return { app, fm, md, call, up, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("media: sign-in needed, Viewer reads only, 401 before the body is read", async () => {
  const { app, call, up, viewer, editor } = await setup();
  assert.equal((await call("GET", "/media")).statusCode, 401);
  assert.equal((await call("GET", "/media", viewer)).statusCode, 200);
  assert.equal((await up({}, "a.png", Buffer.from("x"))).statusCode, 401);
  assert.equal((await up(viewer, "a.png", Buffer.from("x"))).statusCode, 403);
  assert.equal((await call("PATCH", "/media/" + "e".repeat(24), viewer, { name: "n.png" })).statusCode, 403);
  assert.equal((await call("DELETE", "/media/" + "e".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("GET", "/media/" + "e".repeat(24) + "/file")).statusCode, 401);
  assert.equal((await up(editor, "a.png", Buffer.from("x"))).statusCode, 201);
  await app.close();
});

test("media upload: file kept, kind and type found, bad input refused", async () => {
  const { app, fm, md, up, call, editor } = await setup();
  const png = Buffer.from([137, 80, 78, 71, 1, 2, 3]);
  const r = await up(editor, "Shop Front.PNG", png);
  assert.equal(r.statusCode, 201);
  const m = r.json().media;
  assert.equal(m.name, "Shop Front.PNG");
  assert.equal(m.kind, "image");
  assert.equal(m.size, 7);
  assert.equal(m.url, "/media/" + m.id + "/file");
  assert.deepEqual(fm.blobs.get(m.id), png);
  assert.equal(md.items.get(m.id).createdBy, "ed@x.com");
  assert.equal((await up(editor, "price list.pdf", Buffer.from("%PDF"), "application/pdf")).json().media.kind, "doc");
  assert.equal((await up(editor, "data.bin", Buffer.from("zz"), "")).json().media.kind, "other");
  assert.equal((await up(editor, "weird", Buffer.from("zz"), "TEXT/Plain")).json().media.type, "text/plain");
  // refused
  assert.equal((await up(editor, "a.png", Buffer.alloc(0))).statusCode, 400, "empty");
  assert.equal((await app.inject({ method: "POST", url: "/media", headers: { ...editor, "content-type": "application/octet-stream" }, payload: Buffer.from("x") })).statusCode, 400, "no name");
  for (const bad of ["x.html", "x.JS", "setup.exe", "run.ps1", "x.php"]) assert.equal((await up(editor, bad, Buffer.from("x"))).statusCode, 400, bad);
  assert.equal((await up(editor, "big.png", Buffer.from("x"), "image/png", { "content-length": String(26 * 1024 * 1024) })).statusCode, 413);
  assert.equal((await call("GET", "/media?limit=100", editor)).json().total, 4, "nothing extra was stored");
  assert.equal(fm.blobs.size, 4, "no stray files");
  await app.close();
});

test("media list: counts, filters, search, sort, pages", async () => {
  const { app, up, call, editor } = await setup();
  await up(editor, "b-banner.jpg", Buffer.alloc(300), "image/jpeg");
  await up(editor, "a-logo.png", Buffer.alloc(100), "image/png");
  await up(editor, "terms.pdf", Buffer.alloc(200), "application/pdf");
  const list = async (qs) => (await call("GET", "/media" + qs, editor)).json();
  const all = await list("");
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, images: 2, docs: 1, other: 0, bytes: 600 });
  assert.equal(all.maxBytes, 25 * 1024 * 1024);
  assert.equal(all.items[0].name, "terms.pdf", "newest first");
  assert.equal((await list("?kind=image")).total, 2);
  assert.equal((await list("?search=LOGO")).total, 1);
  assert.equal((await list("?search=.*")).total, 0);
  assert.deepEqual((await list("?sort=name")).items.map((x) => x.name), ["a-logo.png", "b-banner.jpg", "terms.pdf"]);
  assert.equal((await list("?sort=-size")).items[0].name, "b-banner.jpg");
  assert.equal((await list("?limit=2&page=2")).items.length, 1);
  assert.equal((await call("GET", "/media?kind=video", editor)).statusCode, 400);
  assert.equal((await call("GET", "/media?sort=password", editor)).statusCode, 400);
  await app.close();
});

test("media file: served with safe headers, 404 for unknown, rename, delete removes the file", async () => {
  const { app, fm, up, call, editor, viewer } = await setup();
  const img = (await up(editor, "logo.svg", Buffer.from("<svg/>"), "image/svg+xml")).json().media;
  const doc = (await up(editor, "notes.txt", Buffer.from("hello"), "text/plain")).json().media;
  const f1 = await call("GET", img.url, viewer);
  assert.equal(f1.statusCode, 200);
  assert.equal(f1.body, "<svg/>");
  assert.equal(f1.headers["content-type"], "image/svg+xml");
  assert.match(f1.headers["content-disposition"], /^inline/);
  assert.match(f1.headers["content-security-policy"], /^sandbox/);
  assert.equal(f1.headers["x-content-type-options"], "nosniff");
  assert.match((await call("GET", doc.url, viewer)).headers["content-disposition"], /^attachment/);
  assert.equal((await call("GET", "/media/" + "e".repeat(24) + "/file", viewer)).statusCode, 404);
  assert.equal((await call("GET", "/media/not-an-id/file", viewer)).statusCode, 400);
  // rename
  const ren = await call("PATCH", "/media/" + img.id, editor, { name: "new logo.svg" });
  assert.equal(ren.json().media.name, "new logo.svg");
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "evil.html" })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "   " })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + img.id, editor, { name: "a.svg", extra: 1 })).statusCode, 400);
  assert.equal((await call("PATCH", "/media/" + "e".repeat(24), editor, { name: "a.png" })).statusCode, 404);
  // delete
  assert.equal((await call("DELETE", "/media/" + img.id, editor)).statusCode, 204);
  assert.equal(fm.blobs.has(img.id), false);
  assert.equal(fm.blobs.has(doc.id), true);
  assert.equal((await call("DELETE", "/media/" + img.id, editor)).statusCode, 404);
  assert.equal((await call("GET", img.url, editor)).statusCode, 404);
  await app.close();
});
