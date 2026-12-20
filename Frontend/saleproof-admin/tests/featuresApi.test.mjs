import test from "node:test";
import assert from "node:assert/strict";
import { FEATURES_DRAFT_PATH, FEATURES_PATH, changedKeys, draftBody, valuesFrom } from "../src/lib/featuresApi.ts";

const KEYS = ["a", "b", "c"];
const live = { a: true, b: false, c: true };

test("paths match the backend routes", () => {
  assert.equal(FEATURES_PATH, "/features");
  assert.equal(FEATURES_DRAFT_PATH, "/features/draft");
});

test("valuesFrom puts the saved draft on top of live", () => {
  const res = { live, draft: { b: true }, hasDraft: true, liveUpdatedAt: null };
  assert.deepEqual(valuesFrom(res), { a: true, b: true, c: true });
  assert.deepEqual(valuesFrom({ live, draft: {}, hasDraft: false, liveUpdatedAt: null }), live);
});

test("changedKeys lists only switches that differ from live", () => {
  assert.deepEqual(changedKeys(KEYS, { a: true, b: true, c: false }, live), ["b", "c"]);
  assert.deepEqual(changedKeys(KEYS, live, live), []);
  // a missing value counts as off
  assert.deepEqual(changedKeys(KEYS, { a: true }, live), ["c"]);
});

test("draftBody sends only real changes, and an empty object when nothing differs", () => {
  assert.deepEqual(draftBody(KEYS, { a: true, b: true, c: false }, live), { features: { b: true, c: false } });
  assert.deepEqual(draftBody(KEYS, live, live), { features: {} });
});