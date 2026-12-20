import test from "node:test";
import assert from "node:assert/strict";
import { changedEntries, historyPath, liveIds, scopeIcon, scopeLabel } from "../src/lib/contentApi.ts";

test("changedEntries keeps only texts that differ from the base", () => {
  const base = (k) => ({ en: k, ur: "" });
  const edits = { a: { en: "a", ur: "" }, b: { en: "B", ur: "" }, c: { en: "c", ur: "x" }, zz: { en: "q", ur: "q" } };
  assert.deepEqual(changedEntries(["a", "b", "c", "d"], edits, base), { b: { en: "B", ur: "" }, c: { en: "c", ur: "x" } });
  assert.deepEqual(changedEntries(["a"], {}, base), {});
});

test("liveIds marks the newest entry of each kind", () => {
  const items = [
    { id: "3", key: "content", by: "x", at: "" },
    { id: "2", key: "theme", by: "x", at: "" },
    { id: "1", key: "content", by: "x", at: "" },
  ];
  assert.deepEqual([...liveIds(items)].sort(), ["2", "3"]);
  assert.equal(liveIds([]).size, 0);
});

test("labels, icons and history path", () => {
  assert.equal(scopeLabel("theme"), "Theme Manager");
  assert.equal(scopeLabel("other"), "other");
  assert.equal(scopeIcon("content"), "type");
  assert.equal(scopeIcon("other"), "upload");
  assert.equal(historyPath(), "/publish/history?limit=50");
  assert.equal(historyPath(500), "/publish/history?limit=100");
});