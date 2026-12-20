import test from "node:test";
import assert from "node:assert/strict";
import { mediaThumbPath } from "../src/lib/mediaApi.ts";

test("mediaThumbPath uses the small picture, but the file itself for SVG", () => {
  assert.equal(mediaThumbPath({ id: "abc", name: "a.png", type: "image/png" }), "/media/abc/thumb");
  assert.equal(mediaThumbPath({ id: "abc", name: "a.JPG", type: "image/jpeg" }), "/media/abc/thumb");
  assert.equal(mediaThumbPath({ id: "abc", name: "logo.svg", type: "image/svg+xml" }), "/media/abc/file");
  assert.equal(mediaThumbPath({ id: "abc", name: "LOGO.SVG", type: "application/octet-stream" }), "/media/abc/file");
  assert.equal(mediaThumbPath({ id: "abc", name: "x", type: "image/svg+xml" }), "/media/abc/file");
});
