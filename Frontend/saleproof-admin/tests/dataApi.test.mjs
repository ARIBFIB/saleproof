import test from "node:test";
import assert from "node:assert/strict";
import { BODY_LIMIT_BYTES, cleanMap, createBody, datasetPath, datasetsPath, patchBody, sameMap, statusLabel, tooBig } from "../src/lib/dataApi.ts";

test("paths match the backend routes", () => {
  assert.equal(datasetsPath(3, " phones ", "published"), "/datasets?page=3&limit=20&sort=-createdAt&search=phones&status=published");
  assert.equal(datasetsPath(0, "", ""), "/datasets?page=1&limit=20&sort=-createdAt");
  assert.equal(datasetPath("abc"), "/datasets/abc");
});

test("cleanMap drops empty entries and sorts keys, sameMap ignores them", () => {
  assert.deepEqual(cleanMap({ price: "cost", name: "title", image: "" }), { name: "title", price: "cost" });
  assert.equal(sameMap({ a: "x", b: "" }, { a: "x" }), true);
  assert.equal(sameMap({ a: "x" }, { a: "y" }), false);
});

test("createBody trims the name and sends a clean map", () => {
  assert.deepEqual(createBody({ name: " Phones ", layout: "store", map: { name: "title", image: "" }, rows: [{ title: "a" }] }), {
    name: "Phones",
    layout: "store",
    map: { name: "title" },
    rows: [{ title: "a" }],
  });
});

test("patchBody sends only changes, and a new format together with its map", () => {
  const base = { name: "Phones", layout: "store", map: { name: "title" } };
  assert.deepEqual(patchBody(base, { ...base, name: " Phones " }), {});
  assert.deepEqual(patchBody(base, { ...base, name: "Mobiles" }), { name: "Mobiles" });
  assert.deepEqual(patchBody(base, { ...base, map: { name: "model", price: "" } }), { map: { name: "model" } });
  assert.deepEqual(patchBody(base, { name: "Phones", layout: "cards", map: { title: "title", image: "" } }), { layout: "cards", map: { title: "title" } });
  assert.deepEqual(patchBody(base, { name: "Phones", layout: "table", map: {} }), { layout: "table", map: {} });
});

test("tooBig follows the server body limit", () => {
  assert.equal(tooBig({ rows: [{ a: "x" }] }), false);
  assert.equal(tooBig({ text: "x".repeat(BODY_LIMIT_BYTES) }), true);
  assert.equal(statusLabel({ published: true }), "Published");
  assert.equal(statusLabel({ published: false }), "Draft");
});
