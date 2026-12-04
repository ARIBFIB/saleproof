import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const dl = memoryDownloads();
  const site = memorySite();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, site: site.store, media: memoryMedia().store, downloads: dl.store, files: fm.store },
  );
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  const put = (h, id, name, body, extra = {}) =>
    app.inject({ method: "PUT", url: "/downloads/" + id + "/file", headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), ...extra }, payload: body });
  const addFile = async (h, title, name, body = Buffer.from("MZ-binary")) => {
    const d = (await call("POST", "/downloads", h, { title, version: "1.0", source: "file" })).json().download;
    const r = await put(h, d.id, name, body);
    return { id: d.id, res: r };
  };
  return { app, fm, dl, call, put, addFile, editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("downloads: sign-in needed; Viewer reads only", async () => {
  const { app, call, put, viewer, editor } = await setup();
  assert.equal((await call("GET", "/downloads")).statusCode, 401);
  assert.equal((await call("GET", "/downloads", viewer)).statusCode, 200);
  assert.equal((await call("POST", "/downloads", {}, { nonsense: 1 })).statusCode, 401, "401 before 400");
  assert.equal((await call("POST", "/downloads", viewer, { title: "App", source: "file" })).statusCode, 403);
  assert.equal((await put({}, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 401);
  assert.equal((await put(viewer, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 403);
  assert.equal((await call("PATCH", "/downloads/" + "e".repeat(24), viewer, { active: false })).statusCode, 403);
  assert.equal((await call("DELETE", "/downloads/" + "e".repeat(24), viewer)).statusCode, 403);
  assert.equal((await call("POST", "/downloads", editor, { title: "App", source: "file" })).statusCode, 201);
  await app.close();
});

test("download create: starts as draft, link needs a real web address, input checked", async () => {
  const { app, call, editor } = await setup();
  const f = await call("POST", "/downloads", editor, { title: "  Desktop app  ", desc: " For shops ", version: "1.2.0", source: "file" });
  assert.equal(f.statusCode, 201);
  const d = f.json().download;
  assert.deepEqual([d.title, d.desc, d.version, d.source, d.published, d.active, d.hasFile, d.platform], ["Desktop app", "For shops", "1.2.0", "file", false, true, false, "other"]);
  const l = await call("POST", "/downloads", editor, { title: "Play Store", source: "link", url: "https://play.google.com/store/apps/details?id=x", platform: "android" });
  assert.equal(l.statusCode, 201);
  assert.equal(l.json().download.platform, "android");
  assert.equal(l.json().download.hasFile, false);
  for (const bad of [
    { title: "A", source: "file" },
    { title: "Ok name", source: "other" },
    { title: "Ok name", source: "link" },
    { title: "Ok name", source: "link", url: "javascript:alert(1)" },
    { title: "Ok name", source: "link", url: "ftp://x.com/a" },
    { title: "Ok name", source: "link", url: "https://x.com/a b" },
    { title: "Ok name", source: "file", url: "https://x.com/a" },
    { title: "Ok name", source: "file", platform: "dos" },
    { title: "Ok name", source: "file", extra: 1 },
  ]) assert.equal((await call("POST", "/downloads", editor, bad)).statusCode, 400, JSON.stringify(bad));
  assert.equal((await call("GET", "/downloads/" + d.id, editor)).json().download.title, "Desktop app");
  assert.equal((await call("GET", "/downloads/" + "e".repeat(24), editor)).statusCode, 404);
  await app.close();
});

test("download file upload: safe unique name, platform from the file, replace, limits", async () => {
  const { app, fm, call, put, editor } = await setup();
  const d = (await call("POST", "/downloads", editor, { title: "Desktop app", source: "file" })).json().download;
  const r = await put(editor, d.id, "My App (v1).exe", Buffer.from("MZ12345"), { "x-file-type": "application/x-msdownload" });
  assert.equal(r.statusCode, 200);
  const x = r.json().download;
  assert.deepEqual([x.fileName, x.originalName, x.size, x.platform, x.hasFile], ["My-App-v1-.exe", "My App (v1).exe", 7, "windows", true]);
  assert.equal(fm.blobs.get(d.id).toString(), "MZ12345");
  // a second item with the same file name gets another name
  const two = (await call("POST", "/downloads", editor, { title: "Copy", source: "file" })).json().download;
  assert.equal((await put(editor, two.id, "My App (v1).exe", Buffer.from("zz"))).json().download.fileName, "My-App-v1--2.exe");
  // replacing the file of the same draft keeps its own name free
  const again = await put(editor, d.id, "My App (v1).exe", Buffer.from("MZ-new"));
  assert.equal(again.json().download.fileName, "My-App-v1-.exe");
  assert.equal(fm.blobs.get(d.id).toString(), "MZ-new");
  assert.equal((await put(editor, two.id, "app.apk", Buffer.from("zz"))).json().download.platform, "android");
  // refused
  assert.equal((await put(editor, d.id, "a.exe", Buffer.alloc(0))).statusCode, 400, "empty");
  assert.equal((await app.inject({ method: "PUT", url: "/downloads/" + d.id + "/file", headers: { ...editor, "content-type": "application/octet-stream" }, payload: Buffer.from("x") })).statusCode, 400, "no name");
  assert.equal((await put(editor, "e".repeat(24), "a.exe", Buffer.from("x"))).statusCode, 404);
  assert.equal((await put(editor, d.id, "a.exe", Buffer.from("x"), { "content-length": String(501 * 1024 * 1024) })).statusCode, 413);
  const link = (await call("POST", "/downloads", editor, { title: "A link", source: "link", url: "https://x.com/a" })).json().download;
  assert.equal((await put(editor, link.id, "a.exe", Buffer.from("x"))).statusCode, 400, "a link has no file");
  assert.equal(fm.blobs.get(d.id).toString(), "MZ-new", "a refused empty upload leaves the old file");
  await app.close();
});

test("download file: sent as attachment, 404 when there is none", async () => {
  const { app, call, addFile, editor, viewer } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe", Buffer.from("MZ-binary"));
  const f = await call("GET", "/downloads/" + id + "/file", viewer);
  assert.equal(f.statusCode, 200);
  assert.equal(f.body, "MZ-binary");
  assert.match(f.headers["content-disposition"], /^attachment/);
  assert.equal(f.headers["content-type"], "application/octet-stream");
  const none = (await call("POST", "/downloads", editor, { title: "No file yet", source: "file" })).json().download;
  assert.equal((await call("GET", "/downloads/" + none.id + "/file", viewer)).statusCode, 404);
  await app.close();
});

test("download edit: details, link, on / off; platform and link rules", async () => {
  const { app, call, addFile, editor } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  const p = await call("PATCH", "/downloads/" + id, editor, { title: " Desktop app 2 ", desc: "New", version: "2.0", active: false });
  assert.deepEqual([p.json().download.title, p.json().download.desc, p.json().download.version, p.json().download.active], ["Desktop app 2", "New", "2.0", false]);
  assert.equal((await call("PATCH", "/downloads/" + link.id, editor, { url: "https://y.com/b", platform: "ios" })).json().download.url, "https://y.com/b");
  assert.equal((await call("GET", "/downloads/" + link.id, editor)).json().download.platform, "ios");
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { url: "https://y.com/b" })).statusCode, 400, "file has no link");
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { platform: "ios" })).statusCode, 400, "file platform comes from the file");
  assert.equal((await call("PATCH", "/downloads/" + link.id, editor, { url: "javascript:x" })).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + id, editor, { title: "x" })).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + id, editor, {})).statusCode, 400);
  assert.equal((await call("PATCH", "/downloads/" + "e".repeat(24), editor, { active: true })).statusCode, 404);
  await app.close();
});

test("download list: counts, filters, search, sort, pages", async () => {
  const { app, call, addFile, editor } = await setup();
  await addFile(editor, "Zeta tool", "zeta.zip", Buffer.alloc(300));
  await addFile(editor, "Alpha app", "alpha.apk", Buffer.alloc(100));
  await call("POST", "/downloads", editor, { title: "Store page", source: "link", url: "https://x.com/s", platform: "ios" });
  const list = async (qs) => (await call("GET", "/downloads" + qs, editor)).json();
  const all = await list("");
  assert.equal(all.total, 3);
  assert.deepEqual(all.stats, { total: 3, published: 0, drafts: 3, active: 3, bytes: 400 });
  assert.equal(all.items[0].title, "Store page", "newest first");
  assert.equal((await list("?platform=android")).total, 1);
  assert.equal((await list("?status=published")).total, 0);
  assert.equal((await list("?search=ALPHA")).total, 1);
  assert.equal((await list("?search=.*")).total, 0);
  assert.deepEqual((await list("?sort=title")).items.map((x) => x.title), ["Alpha app", "Store page", "Zeta tool"]);
  assert.equal((await list("?sort=-size")).items[0].title, "Zeta tool");
  assert.equal((await list("?limit=2&page=2")).items.length, 1);
  assert.equal((await call("GET", "/downloads?platform=dos", editor)).statusCode, 400);
  await app.close();
});

test("download delete: record and file removed", async () => {
  const { app, fm, call, addFile, editor } = await setup();
  const { id } = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  assert.equal(fm.blobs.has(id), true);
  assert.equal((await call("DELETE", "/downloads/" + id, editor)).statusCode, 204);
  assert.equal(fm.blobs.has(id), false);
  assert.equal((await call("DELETE", "/downloads/" + link.id, editor)).statusCode, 204);
  assert.equal((await call("DELETE", "/downloads/" + id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/downloads", editor)).json().total, 0);
  await app.close();
});

test("publish center: complete downloads wait, publish, live file is locked, discard removes files", async () => {
  const { app, fm, call, put, addFile, editor } = await setup();
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409, "nothing waiting");
  const a = await addFile(editor, "Desktop app", "setup.exe");
  const link = (await call("POST", "/downloads", editor, { title: "Store", source: "link", url: "https://x.com/a" })).json().download;
  const empty = (await call("POST", "/downloads", editor, { title: "Not ready", source: "file" })).json().download;
  const pending = (await call("GET", "/publish/pending", editor)).json();
  assert.deepEqual(pending.items, [{ id: "downloads", title: "2 downloads", meta: "Downloads Manager - waiting to go live" }], "a file that was not uploaded does not wait");
  // discard only downloads
  const b = await addFile(editor, "Second file", "second.zip");
  assert.deepEqual((await call("POST", "/publish/discard", editor, { scopes: ["downloads"] })).json(), { discarded: ["downloads"] });
  assert.equal(fm.blobs.has(a.id), false);
  assert.equal(fm.blobs.has(b.id), false);
  assert.equal((await call("GET", "/downloads/" + link.id, editor)).statusCode, 404);
  assert.equal((await call("GET", "/downloads/" + empty.id, editor)).statusCode, 200, "incomplete draft stays");
  // publish
  const c = await addFile(editor, "Third file", "third.apk");
  await call("POST", "/downloads", editor, { title: "Store 2", source: "link", url: "https://x.com/b" });
  assert.deepEqual((await call("POST", "/publish", editor, { scopes: ["downloads"] })).json(), { published: ["downloads"] });
  const live = (await call("GET", "/downloads?status=published", editor)).json();
  assert.equal(live.total, 2);
  assert.ok(live.items[0].publishedAt);
  assert.deepEqual((await call("GET", "/downloads", editor)).json().stats, { total: 3, published: 2, drafts: 1, active: 3, bytes: 9 });
  assert.equal((await call("POST", "/publish", editor)).statusCode, 409);
  // a live download keeps its file but its details can change
  assert.equal((await put(editor, c.id, "other.apk", Buffer.from("zz"))).statusCode, 409);
  assert.equal(fm.blobs.get(c.id).toString(), "MZ-binary");
  assert.equal((await call("PATCH", "/downloads/" + c.id, editor, { active: false })).statusCode, 200);
  assert.equal((await call("POST", "/publish", editor, { scopes: ["nonsense"] })).statusCode, 400);
  await app.close();
});
