import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "b".repeat(24), role: "Editor", email: "ed@x.com" }),
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const fm = memoryFiles();
  const md = memoryMedia();
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    { ping: async () => true, store: mem.store, admin: mem.store, media: md.store, downloads: memoryDownloads().store, files: fm.store },
  );
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const editor = as("b".repeat(24));
  const viewer = as("c".repeat(24));
  const up = async (name, body, type = "image/png") => {
    const r = await app.inject({
      method: "POST",
      url: "/media",
      headers: { ...editor, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-type": type },
      payload: body,
    });
    return r;
  };
  const thumb = (id, h = viewer) => app.inject({ method: "GET", url: "/media/" + id + "/thumb", headers: h });
  return { app, fm, up, thumb };
}

// A real 1000 x 600 picture, made on the spot.
const big = (fmt) => {
  const image = sharp({ create: { width: 1000, height: 600, channels: 3, background: { r: 200, g: 60, b: 60 } } });
  return image[fmt]().toBuffer();
};

test("thumb: a big picture comes back small, as WebP, with cache headers", async () => {
  const { app, up, thumb } = await setup();
  const png = await big("png");
  const id = (await up("big.png", png)).json().media.id;
  const r = await thumb(id);
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers["content-type"], "image/webp");
  assert.match(r.headers["cache-control"], /private/);
  const meta = await sharp(r.rawPayload).metadata();
  assert.equal(meta.format, "webp");
  assert.ok(meta.width <= 320 && meta.height <= 320, "fits in 320 x 320");
  assert.equal(meta.width, 320);
  assert.equal(meta.height, 192, "keeps the shape");
  assert.ok(r.rawPayload.length < png.length, "smaller than the original");
  const again = await thumb(id);
  assert.deepEqual(again.rawPayload, r.rawPayload, "same answer the second time");
  const jpg = (await up("photo.jpg", await big("jpeg"), "image/jpeg")).json().media.id;
  assert.equal((await thumb(jpg)).statusCode, 200);
  await app.close();
});

test("thumb: sign-in needed, unknown id is 404, other kinds and broken pictures are 415", async () => {
  const { app, up, thumb } = await setup();
  const id = (await up("a.png", await big("png"))).json().media.id;
  assert.equal((await thumb(id, {})).statusCode, 401);
  assert.equal((await thumb("e".repeat(24))).statusCode, 404);
  assert.equal((await thumb("not-an-id")).statusCode, 400);
  const pdf = (await up("doc.pdf", Buffer.from("%PDF-1.4 hello"), "application/pdf")).json().media.id;
  assert.equal((await thumb(pdf)).statusCode, 415, "not a picture");
  const svg = (await up("logo.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml")).json().media.id;
  assert.equal((await thumb(svg)).statusCode, 415, "svg is shown as the file itself");
  const broken = (await up("broken.png", Buffer.from("not really a picture"))).json().media.id;
  assert.equal((await thumb(broken)).statusCode, 415, "cannot be opened");
  await app.close();
});

test("thumb: a deleted picture has no thumbnail any more", async () => {
  const { app, up, thumb } = await setup();
  const id = (await up("gone.png", await big("png"))).json().media.id;
  assert.equal((await thumb(id)).statusCode, 200);
  const del = await app.inject({ method: "DELETE", url: "/media/" + id, headers: { authorization: "Bearer t-" + "b".repeat(30) } });
  assert.equal(del.statusCode, 204);
  assert.equal((await thumb(id)).statusCode, 404);
  await app.close();
});
