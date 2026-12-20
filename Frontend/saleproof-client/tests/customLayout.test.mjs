import test from "node:test";
import assert from "node:assert/strict";
import { toDataset, toOptions } from "../src/lib/publicApi.ts";
import { CFG, cfgFor } from "../src/lib/layouts.ts";

const body = (layout, options) => ({ dataset: { name: "Doctors", layout, map: { title: "name" }, rows: [{ name: "Dr Ali" }], options } });

test("a custom data set keeps its options from the API", () => {
  const d = toDataset(body("custom", { view: "grid", button: "  Book now  " }), "s1");
  assert.equal(d.layout, "custom");
  assert.deepEqual(d.options, { view: "grid", button: "Book now" });
});

test("broken or missing options give a plain list", () => {
  assert.deepEqual(toDataset(body("custom", undefined), "s1").options, { view: "list" });
  assert.deepEqual(toDataset(body("custom", { view: "carousel", button: 5 }), "s1").options, { view: "list" });
  assert.deepEqual(toOptions({ view: "table", button: "x".repeat(60) }).button?.length, 30);
});

test("other formats ignore options", () => {
  const d = toDataset(body("store", { view: "grid" }), "s1");
  assert.equal(d.options, undefined);
});

test("cfgFor: custom takes view and button from the options, fixed formats are untouched", () => {
  const c = cfgFor("custom", { view: "grid", button: "Book" });
  assert.equal(c.view, "grid");
  assert.equal(c.action, "Book");
  assert.equal(c.call, "phone");
  assert.equal(c.cart, undefined);
  assert.equal(cfgFor("custom").view, "list");
  assert.equal(cfgFor("custom", { view: "table" }).action, undefined);
  assert.equal(cfgFor("store", { view: "table" }), CFG.store);
});
