// Real database test for Media Library and Downloads. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and a throw-away upload folder, and cleans up at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { Download, ensureDownloadIndexes, mongoDownloadStore } from "../src/downloads/mongoStore.ts";
import { diskStorage } from "../src/files/diskStorage.ts";
import { ensureMediaIndexes, MediaFile, mongoMediaStore } from "../src/media/mongoStore.ts";
import { ensureSiteIndexes, mongoSiteStore } from "../src/site/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
let app;
let h;
let dir;

before(async () => {
  if (skip) return;
  dir = await mkdtemp(join(tmpdir(), "sp-db-files-"));
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureSiteIndexes();
  await ensureMediaIndexes();
  await ensureDownloadIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: pingDb, store: mongoStore, admin: mongoStore, site: mongoSiteStore, media: mongoMediaStore, downloads: mongoDownloadStore, files: diskStorage(dir) },
  );
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  try {
    await app.close();
    for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  } finally {
    await closeDb();
    await rm(dir, { recursive: true, force: true });
  }
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
const upload = (method, url, name, body, type = "application/octet-stream") =>
  app.inject({ method, url, headers: { ...h, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type }, payload: body });

test("database media: indexes, upload, file on disk, list, stats, rename, delete", { skip }, async () => {
  const idx = Object.keys(await MediaFile.collection.indexInformation());
  assert.ok(idx.includes("kind_1_createdAt_-1"));
  const png = Buffer.from([137, 80, 78, 71, 1, 2, 3, 4]);
  const r = await upload("POST", "/media", "Shop Front.png", png, "image/png");
  assert.equal(r.statusCode, 201);
  const m = r.json().media;
  assert.deepEqual(await readdir(dir), [m.id]);
  const f = await call("GET", m.url, h);
  assert.equal(f.statusCode, 200);
  assert.deepEqual(f.rawPayload, png);
  assert.equal(f.headers["content-type"], "image/png");
  await upload("POST", "/media", "price-list.pdf", Buffer.from("%PDF-1.4"), "application/pdf");
  const all = (await call("GET", "/media", h)).json();
  assert.equal(all.total, 2);
  assert.deepEqual(all.stats, { total: 2, images: 1, docs: 1, other: 0, bytes: 16 });
  assert.equal((await call("GET", "/media?kind=doc", h)).json().items[0].name, "price-list.pdf");
  assert.equal((await call("GET", "/media?search=.*", h)).json().total, 0, "regex characters are plain text");
  assert.equal((await call("GET", "/media?search=shop", h)).json().total, 1);
  assert.equal((await call("PATCH", "/media/" + m.id, h, { name: "front.png" })).json().media.name, "front.png");
  assert.equal((await call("DELETE", "/media/" + m.id, h)).statusCode, 204);
  assert.equal(await MediaFile.countDocuments(), 1);
  assert.equal((await readdir(dir)).length, 1, "the file is removed with the record");
  assert.equal((await call("GET", m.url, h)).statusCode, 404);
});

test("database downloads: file name index, upload, unique names, publish, discard", { skip }, async () => {
  const idx = Object.keys(await Download.collection.indexInformation());
  assert.ok(idx.includes("fileName_1"));
  const make = async (title, name, body = "MZ-data") => {
    const d = (await call("POST", "/downloads", h, { title, version: "1.0", source: "file" })).json().download;
    const r = await upload("PUT", "/downloads/" + d.id + "/file", name, Buffer.from(body));
    assert.equal(r.statusCode, 200);
    return r.json().download;
  };
  const a = await make("Desktop app", "setup.exe");
  const b = await make("Desktop copy", "setup.exe");
  assert.deepEqual([a.fileName, b.fileName], ["setup.exe", "setup-2.exe"]);
  assert.equal(a.platform, "windows");
  // two items without a file name do not clash on the unique index
  await call("POST", "/downloads", h, { title: "Empty one", source: "file" });
  await call("POST", "/downloads", h, { title: "Empty two", source: "file" });
  const link = (await call("POST", "/downloads", h, { title: "Play Store", source: "link", url: "https://play.google.com/x", platform: "android" })).json().download;
  const all = (await call("GET", "/downloads?limit=100", h)).json();
  assert.equal(all.total, 5);
  assert.deepEqual(all.stats, { total: 5, published: 0, drafts: 5, active: 5, bytes: 14 });
  assert.equal((await call("GET", "/downloads?platform=android", h)).json().items[0].id, link.id);
  assert.equal((await call("GET", "/downloads?search=.*", h)).json().total, 0);
  // Publish Center: the two empty ones are not complete and do not wait
  assert.equal((await call("GET", "/publish/pending", h)).json().items[0].title, "3 downloads");
  const c = await make("Third", "third.apk");
  assert.deepEqual((await call("POST", "/publish/discard", h, { scopes: ["downloads"] })).json(), { discarded: ["downloads"] });
  assert.equal(await Download.countDocuments(), 2, "only the two incomplete drafts are left");
  assert.equal((await readdir(dir)).length, 1, "files of discarded downloads are removed (only the media file is left)");
  const d = await make("Fourth", "fourth.zip");
  assert.deepEqual((await call("POST", "/publish", h, { scopes: ["downloads"] })).json(), { published: ["downloads"] });
  const live = (await call("GET", "/downloads?status=published", h)).json();
  assert.equal(live.total, 1);
  assert.ok(live.items[0].publishedAt);
  assert.equal((await upload("PUT", "/downloads/" + d.id + "/file", "again.zip", Buffer.from("zz"))).statusCode, 409, "a live download keeps its file");
  assert.equal((await call("PATCH", "/downloads/" + d.id, h, { active: false })).json().download.active, false);
  assert.equal((await mongoDownloadStore.listLive()).length, 0, "switched off");
  assert.equal(c.fileName, "third.apk");
  assert.equal((await call("DELETE", "/downloads/" + d.id, h)).statusCode, 204);
  assert.equal((await readdir(dir)).length, 1);
});
