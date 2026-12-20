import test from "node:test";
import assert from "node:assert/strict";
import { BACKUP_PATH, RESTORE_PATH, backupFileName, docLabel, parseApiBackup, summarizeApi } from "../src/lib/backupApi.ts";

const good = {
  format: "saleproof-backup",
  version: 1,
  createdAt: "2026-12-20T10:00:00Z",
  docs: [
    { key: "content", live: { a: 1 }, draft: null },
    { key: "ads", draft: [] },
  ],
};

test("paths match the backend routes", () => {
  assert.equal(BACKUP_PATH, "/backup");
  assert.equal(RESTORE_PATH, "/backup/restore");
});

test("parseApiBackup accepts a server backup and keeps only known fields", () => {
  const r = parseApiBackup(JSON.stringify({ ...good, extra: 1 }));
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.deepEqual(Object.keys(r.backup).sort(), ["createdAt", "docs", "format", "version"]);
    assert.deepEqual(r.backup.docs[0], { key: "content", live: { a: 1 } });
    assert.deepEqual(r.backup.docs[1], { key: "ads", draft: [] });
  }
});

test("parseApiBackup refuses wrong files", () => {
  assert.equal(parseApiBackup("not json").ok, false);
  assert.equal(parseApiBackup(JSON.stringify({ app: "saleproof-admin", version: 1, data: {} })).ok, false);
  assert.equal(parseApiBackup(JSON.stringify({ ...good, version: 2 })).ok, false);
  assert.equal(parseApiBackup(JSON.stringify({ ...good, docs: [] })).ok, false);
  assert.equal(parseApiBackup(JSON.stringify({ ...good, docs: [{ live: 1 }] })).ok, false);
  assert.equal(parseApiBackup(JSON.stringify({ ...good, docs: Array.from({ length: 21 }, () => ({ key: "ads" })) })).ok, false);
});

test("summarizeApi gives a readable label and marks empty items", () => {
  const r = parseApiBackup(JSON.stringify({ ...good, docs: [...good.docs, { key: "x" }] }));
  assert.equal(r.ok, true);
  if (r.ok)
    assert.deepEqual(summarizeApi(r.backup), [
      { label: "Website content", usable: true },
      { label: "Ads", usable: true },
      { label: "x", usable: false },
    ]);
  assert.equal(docLabel("theme"), "Theme");
});

test("backupFileName uses the date", () => {
  assert.equal(backupFileName(new Date("2026-12-20T10:00:00Z")), "saleproof-backup-2026-12-20.json");
});
