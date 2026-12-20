import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, cleanOptions, createBody, patchBody, sameOptions } from "../src/lib/dataApi.ts";
import { LAYOUTS, LAYOUT_ORDER, analyze, autoMap, suggestLayout } from "../src/lib/datasets.ts";

test("createBody sends options for the custom format only", () => {
  const rows = [{ a: 1 }];
  assert.deepEqual(createBody({ name: " Docs ", layout: "custom", map: { title: "a", price: "" }, rows, options: { view: "grid", button: "  Book  " } }), {
    name: "Docs",
    layout: "custom",
    map: { title: "a" },
    rows,
    options: { view: "grid", button: "Book" },
  });
  assert.deepEqual(createBody({ name: "Docs", layout: "custom", map: {}, rows }).options, { view: "list" });
  assert.equal("options" in createBody({ name: "Docs", layout: "store", map: {}, rows, options: { view: "grid" } }), false);
});

test("cleanOptions: unknown view is a list, blank or long button text is cut", () => {
  assert.deepEqual(cleanOptions({ view: "carousel", button: "   " }), { view: "list" });
  assert.equal(cleanOptions({ view: "table", button: "x".repeat(50) }).button.length, 30);
  assert.deepEqual(cleanOptions(null), DEFAULT_OPTIONS);
  assert.equal(sameOptions({ view: "list" }, { view: "list", button: " " }), true);
  assert.equal(sameOptions({ view: "list" }, { view: "grid" }), false);
});

test("patchBody: options travel when custom is entered or changed, never for other formats", () => {
  const custom = { name: "D", layout: "custom", map: { title: "a" }, options: { view: "list" } };
  assert.deepEqual(patchBody(custom, { ...custom }), {});
  assert.deepEqual(patchBody(custom, { ...custom, options: { view: "grid" } }), { options: { view: "grid" } });
  assert.deepEqual(patchBody(custom, { ...custom, options: { view: "list", button: "Call" } }), { options: { view: "list", button: "Call" } });
  const store = { name: "D", layout: "store", map: { name: "a" } };
  assert.deepEqual(patchBody(store, { name: "D", layout: "custom", map: { title: "a" } }), {
    layout: "custom",
    map: { title: "a" },
    options: { view: "list" },
  });
  assert.deepEqual(patchBody(custom, { name: "D", layout: "store", map: { name: "a" }, options: { view: "grid" } }), { layout: "store", map: { name: "a" } });
});

test("custom format is registered before table and is never suggested on its own", () => {
  assert.ok(LAYOUT_ORDER.indexOf("custom") > 0 && LAYOUT_ORDER.indexOf("custom") < LAYOUT_ORDER.indexOf("table"));
  assert.deepEqual(
    LAYOUTS.custom.slots.map((s) => s.key),
    ["title", "line1", "line2", "line3", "chip1", "chip2", "price", "image", "phone"],
  );
  const rows = [{ name: "Dr Ali", description: "ENT", city: "Lahore", status: "open", price: 1500, image: "https://a.com/x.png", phone: "0300 1234567" }];
  assert.notEqual(suggestLayout(analyze(rows)), "custom");
  const map = autoMap("custom", analyze(rows));
  assert.deepEqual(
    [map.title, map.line1, map.line2, map.chip1, map.price, map.image, map.phone],
    ["name", "description", "city", "status", "price", "image", "phone"],
  );
});
