import test from "node:test";
import assert from "node:assert/strict";
import { ADS_DRAFT_PATH, ADS_PATH, ADS_SHOPS_PATH, AD_LIMITS, IMAGE_QUALITIES, checkAdLimits, whereLabel, workingList } from "../src/lib/adsApi.ts";

test("paths match the backend routes", () => {
  assert.equal(ADS_PATH, "/ads");
  assert.equal(ADS_DRAFT_PATH, "/ads/draft");
  assert.match(ADS_SHOPS_PATH, /limit=100/);
});

test("workingList shows the draft when there is one, else live", () => {
  const live = [{ id: "a" }];
  assert.deepEqual(workingList({ draft: [{ id: "b" }, { id: "c" }], live, hasDraft: true, liveUpdatedAt: null }), [{ id: "b" }, { id: "c" }]);
  assert.deepEqual(workingList({ draft: null, live, hasDraft: false, liveUpdatedAt: null }), live);
  // an empty draft is still a draft (all ads removed, waiting to publish)
  assert.deepEqual(workingList({ draft: [], live, hasDraft: true, liveUpdatedAt: null }), []);
});

test("checkAdLimits follows the server limits", () => {
  const ok = { title: "Eid sale", text: "", link: "https://a.pk", image: "" };
  assert.equal(checkAdLimits(ok), "");
  assert.match(checkAdLimits({ ...ok, title: "x".repeat(AD_LIMITS.title + 1) }), /title is too long/);
  assert.match(checkAdLimits({ ...ok, text: "x".repeat(AD_LIMITS.text + 1) }), /short line/);
  assert.match(checkAdLimits({ ...ok, link: "https://" + "a".repeat(AD_LIMITS.link) }), /link is too long/);
  assert.match(checkAdLimits({ ...ok, image: "x".repeat(AD_LIMITS.image + 1) }), /picture is too big/);
  assert.equal(checkAdLimits({ ...ok, title: "x".repeat(AD_LIMITS.title) }), "");
});

test("whereLabel names up to two shops and counts the rest", () => {
  const shops = [{ id: "1", name: "Ali" }, { id: "2", name: "Noor" }, { id: "3", name: "Khan" }];
  assert.equal(whereLabel([], shops), "All shops");
  assert.equal(whereLabel(["1"], shops), "Ali");
  assert.equal(whereLabel(["1", "2"], shops), "Ali, Noor");
  assert.equal(whereLabel(["1", "2", "3"], shops), "Ali, Noor +1");
  // shops that are not in the list are counted, not called "removed"
  assert.equal(whereLabel(["9"], shops), "1 selected shop");
  assert.equal(whereLabel(["8", "9"], shops), "2 selected shops");
  assert.equal(whereLabel(["1", "9"], shops), "Ali");
});

test("image qualities go from best to smallest", () => {
  const q = [...IMAGE_QUALITIES];
  assert.deepEqual(q, [...q].sort((a, b) => b - a));
  assert.ok(q.length >= 3);
});