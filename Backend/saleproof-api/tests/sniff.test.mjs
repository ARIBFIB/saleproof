import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

// Real 1x1 pictures, so the first bytes are the true signatures.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const JPG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=",
  "base64",
);

async function setup() {
  const mem = await memoryStore([await owner({ id: "b".repeat(24), role: "Editor", email: "ed@x.com" })]);
  const fm = memoryFiles();
  const md = memoryMedia();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, media: md.store, downloads: memoryDownloads().store, files: fm.store },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const up = (name, body, type = "image/png") =>
    app.inject({
      method: "POST",
      url: "/media",
      headers: { authorization: "Bearer " + token, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type },
      payload: body,
    });
  return { app, fm, md, up };
}

test("media content check: real pictures pass and the real type is kept", async () => {
  const { app, up } = await setup();
  const a = await up("logo.png", PNG, "text/plain");
  assert.equal(a.statusCode, 201);
  assert.equal(a.json().media.type, "image/png", "type comes from the bytes, not the header");
  assert.equal(a.json().media.kind, "image");
  const b = await up("photo.jpeg", JPG, "image/jpeg");
  assert.equal(b.statusCode, 201);
  assert.equal(b.json().media.type, "image/jpeg");
  await app.close();
});

test("media content check: wrong or hidden content is refused and nothing is kept", async () => {
  const { app, fm, md, up } = await setup();
  assert.equal((await up("fake.png", JPG)).statusCode, 400, "a jpeg named .png");
  assert.equal((await up("fake.pdf", PNG, "application/pdf")).statusCode, 400, "a picture named .pdf");
  assert.equal((await up("page.png", Buffer.from("<!DOCTYPE html><script>alert(1)</script>"))).statusCode, 400, "a page named .png");
  assert.equal((await up("note.txt", Buffer.from("<html><body>hi</body></html>"), "text/plain")).statusCode, 400, "a page named .txt");
  const exe = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(120)]);
  const r = await up("photo.png", exe);
  assert.equal(r.statusCode, 400, "a program named .png");
  assert.equal(fm.blobs.size, 0, "no stray files");
  assert.equal(md.items.size, 0, "no records");
  await app.close();
});

test("media content check: normal text and SVG still work", async () => {
  const { app, up } = await setup();
  assert.equal((await up("notes.txt", Buffer.from("price list: 1, 2, 3"), "text/plain")).statusCode, 201);
  assert.equal((await up("a.csv", Buffer.from("a,b\n1,2\n"), "text/csv")).statusCode, 201);
  assert.equal(
    (await up("mark.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), "image/svg+xml")).statusCode,
    201,
    "sandbox serves it safely",
  );
  await app.close();
});
