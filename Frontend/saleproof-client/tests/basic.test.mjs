import test from "node:test";
import assert from "node:assert/strict";
import { indexOfRow, rowIds } from "../src/lib/rowid.ts";
import { pickAd } from "../src/lib/ads.ts";
import { isImage, money } from "../src/lib/format.ts";

test("record ids stay the same when the list is reordered", () => {
  const a = { name: "A" }, b = { name: "B" };
  assert.equal(rowIds([a, b])[0], rowIds([b, a])[1]);
  const rows = [a, a];
  const ids = rowIds(rows);
  assert.notEqual(ids[0], ids[1]);
  assert.equal(indexOfRow(rows, ids[1]), 1);
  assert.equal(indexOfRow(rows, "rmissing"), -1);
});

test("ads: only active, targeted, web-link ads are shown", () => {
  const ad = { slot: "top", active: true, target: [], start: "", end: "", link: "https://example.com" };
  const pick = (extra) => pickAd({ ads: [{ ...ad, ...extra }] }, "s1", "top");
  assert.ok(pick({}));
  assert.equal(pick({ active: false }), null);
  assert.equal(pick({ target: ["s2"] }), null);
  assert.equal(pick({ end: "2000-01-01" }), null);
  assert.equal(pick({ link: "javascript:alert(1)" }), null);
});

test("price text and image check", () => {
  assert.equal(money("1500"), "Rs 1,500");
  assert.equal(money("call us"), "call us");
  assert.equal(isImage("javascript:alert(1)"), false);
});