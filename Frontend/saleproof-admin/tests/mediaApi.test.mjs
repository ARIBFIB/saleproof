import test from "node:test";
import assert from "node:assert/strict";
import { mediaFilePath, mediaKeys, mediaPath, mediaUploadHeaders, uploadProblem } from "../src/lib/mediaApi.ts";

test("mediaPath builds the list address with paging, search and kind", () => {
  assert.equal(mediaPath(1, "", "All"), "/media?page=1&limit=24&sort=-createdAt");
  assert.equal(mediaPath(3, " logo ", "Images"), "/media?page=3&limit=24&sort=-createdAt&search=logo&kind=image");
  assert.equal(mediaPath(0, "", "Documents"), "/media?page=1&limit=24&sort=-createdAt&kind=doc");
  assert.equal(mediaPath(2, "a&b", "Other", 5), "/media?page=2&limit=5&sort=-createdAt&search=a%26b&kind=other");
});

test("mediaFilePath and mediaKeys", () => {
  assert.equal(mediaFilePath("abc"), "/media/abc/file");
  assert.deepEqual(mediaKeys.all, ["media"]);
  assert.deepEqual(mediaKeys.list(2, "x", "Images"), ["media", "list", 2, "x", "Images"]);
});

test("mediaUploadHeaders encodes the name, keeps octet-stream and skips an empty type", () => {
  const h = mediaUploadHeaders("Shop Front (1).png", "image/png");
  assert.equal(h["Content-Type"], "application/octet-stream");
  assert.equal(decodeURIComponent(h["x-file-name"]), "Shop Front (1).png");
  assert.equal(h["x-file-type"], "image/png");
  assert.equal("x-file-type" in mediaUploadHeaders("a.bin", ""), false);
  assert.equal(decodeURIComponent(mediaUploadHeaders("\u0633\u06cc\u0644.png", "")["x-file-name"]), "\u0633\u06cc\u0644.png");
});

test("uploadProblem refuses empty and too big files only", () => {
  const MB = 1024 * 1024;
  assert.equal(uploadProblem({ name: "a.png", size: 10 }, 25 * MB), "");
  assert.equal(uploadProblem({ name: "a.png", size: 0 }, 25 * MB), "a.png (empty file)");
  assert.equal(uploadProblem({ name: "big.pdf", size: 26 * MB }, 25 * MB), "big.pdf (over 25 MB)");
  assert.equal(uploadProblem({ name: "ok.pdf", size: 25 * MB }, 25 * MB), "");
});
