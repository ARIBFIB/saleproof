import test from "node:test";
import assert from "node:assert/strict";
import {
  createBody,
  downloadFilePath,
  downloadPath,
  downloadUploadHeaders,
  downloadsPath,
  editBody,
  platformFromLink,
  savedName,
  statusLabel,
} from "../src/lib/downloadsApi.ts";

const form = { title: " App ", desc: "", version: "1.0", source: "link", link: " https://x.pk/app.apk?dl=1 ", platform: "auto" };
const row = {
  id: "a".repeat(24),
  title: "App",
  desc: "",
  version: "1.0",
  platform: "android",
  source: "link",
  fileName: "",
  originalName: "",
  size: 0,
  url: "https://x.pk/app.apk?dl=1",
  hasFile: false,
  published: false,
  publishedAt: null,
  active: true,
  created: "",
  createdAt: null,
};

test("paths match the backend routes", () => {
  assert.equal(downloadsPath(2, " tool ", "draft"), "/downloads?page=2&limit=20&sort=-createdAt&search=tool&status=draft");
  assert.equal(downloadsPath(0, "", ""), "/downloads?page=1&limit=20&sort=-createdAt");
  assert.equal(downloadPath("x"), "/downloads/x");
  assert.equal(downloadFilePath("x"), "/downloads/x/file");
});

test("upload headers encode the name and skip an empty type", () => {
  assert.deepEqual(downloadUploadHeaders("my app.exe", ""), { "Content-Type": "application/octet-stream", "x-file-name": "my%20app.exe" });
  assert.equal(downloadUploadHeaders("a.zip", "application/zip")["x-file-type"], "application/zip");
});

test("platformFromLink reads the file name and ignores the query", () => {
  assert.equal(platformFromLink("https://x.pk/App.EXE?x=.apk"), "windows");
  assert.equal(platformFromLink("https://x.pk/app.ipa"), "ios");
  assert.equal(platformFromLink("https://x.pk/page"), "other");
});

test("createBody: a link has url and platform, a file has neither", () => {
  assert.deepEqual(createBody(form), { title: "App", desc: "", version: "1.0", source: "link", url: "https://x.pk/app.apk?dl=1", platform: "android" });
  assert.deepEqual(createBody({ ...form, platform: "mac" }).platform, "mac");
  assert.deepEqual(createBody({ ...form, source: "file", link: "" }), { title: "App", desc: "", version: "1.0", source: "file" });
});

test("editBody keeps only real changes", () => {
  assert.deepEqual(editBody(row, { ...form, title: "App", link: row.url, platform: "android" }), {});
  assert.deepEqual(editBody(row, { ...form, title: "App 2", link: row.url, platform: "android" }), { title: "App 2" });
  assert.deepEqual(editBody(row, { ...form, link: "https://x.pk/app.exe" }), { url: "https://x.pk/app.exe", platform: "windows" });
  const file = { ...row, source: "file", url: "" };
  assert.deepEqual(editBody(file, { ...form, source: "file", link: "ignored", platform: "ios" }), {});
});

test("statusLabel and savedName", () => {
  assert.equal(statusLabel({ published: false, active: true }), "Draft");
  assert.equal(statusLabel({ published: true, active: true }), "Visible");
  assert.equal(statusLabel({ published: true, active: false }), "Hidden");
  assert.equal(savedName({ originalName: "My App.exe", fileName: "My-App.exe" }), "My App.exe");
  assert.equal(savedName({ originalName: "", fileName: "" }), "download");
});
