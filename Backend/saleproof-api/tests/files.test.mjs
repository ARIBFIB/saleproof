import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { diskStorage } from "../src/files/diskStorage.ts";
import { cleanFileName, safeFileName } from "../src/files/id.ts";

const ID = "a".repeat(24);

test("disk storage: save, open, replace, too big, remove, bad id", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sp-files-"));
  try {
    const st = diskStorage(join(dir, "nested"));
    assert.equal(await st.save(ID, Readable.from([Buffer.from("hello "), Buffer.from("world")]), 100), 11);
    const f = await st.open(ID);
    assert.equal(f.size, 11);
    const chunks = [];
    for await (const c of f.stream) chunks.push(c);
    assert.equal(Buffer.concat(chunks).toString(), "hello world");
    assert.equal(await st.save(ID, Readable.from([Buffer.from("new")]), 100), 3, "replaced");
    assert.equal((await readFile(join(dir, "nested", ID))).toString(), "new");
    assert.equal(await st.save(ID, Readable.from([]), 100), 0, "empty is not stored");
    assert.equal((await readFile(join(dir, "nested", ID))).toString(), "new", "old file stays");
    assert.equal(await st.save("b".repeat(24), Readable.from([Buffer.alloc(50)]), 10), null, "too big");
    assert.deepEqual((await readdir(join(dir, "nested"))).sort(), [ID], "no half file is left behind");
    await st.remove(ID);
    assert.equal(await st.open(ID), null);
    await st.remove(ID);
    await assert.rejects(() => st.save("../evil", Readable.from([Buffer.from("x")]), 10));
    await assert.rejects(() => st.open("../../etc/passwd"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("file names: cleaned, safe, never repeated", () => {
  assert.equal(cleanFileName(encodeURIComponent("my photo.png")), "my photo.png");
  assert.equal(cleanFileName(encodeURIComponent("C:\\Users\\x\\a.png")), "a.png");
  assert.equal(cleanFileName(encodeURIComponent("../../etc/passwd")), "passwd");
  assert.equal(cleanFileName(encodeURIComponent(".htaccess")), "htaccess");
  assert.equal(cleanFileName(undefined), "");
  assert.equal(cleanFileName("%E0%A4%A"), "", "broken encoding");
  assert.equal(cleanFileName("a".repeat(121)), "");
  assert.equal(safeFileName("My App (v1).apk", []), "My-App-v1-.apk");
  assert.equal(safeFileName("app.apk", ["app.apk", "app-2.apk"]), "app-3.apk");
  assert.equal(safeFileName("...", []), "file");
});
