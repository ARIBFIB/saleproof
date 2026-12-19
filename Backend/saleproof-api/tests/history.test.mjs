import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryHistory } from "./helpers/historyMemory.mjs";

const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };

async function setup() {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
    { id: "c".repeat(24), email: "vw@x.com", name: "Vw", role: "Viewer", passwordHash: hash },
  ]);
  const site = memorySite();
  const history = memoryHistory();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, site: site.store, history: history.store });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, history, owner: as("a".repeat(24)), editor: as("b".repeat(24)), viewer: as("c".repeat(24)) };
}

test("history: publish is recorded, rollback restores an older version and keeps the draft", async () => {
  const { app, call, editor, viewer } = await setup();
  await call("PUT", "/theme/draft", editor, THEME);
  assert.equal((await call("POST", "/publish", editor)).statusCode, 200);
  await call("PUT", "/theme/draft", editor, { ...THEME, primary: "#ff0000" });
  assert.equal((await call("POST", "/publish", editor)).statusCode, 200);

  const list = (await call("GET", "/publish/history?key=theme", viewer)).json().items;
  assert.equal(list.length, 2);
  const [newest, oldest] = list;
  assert.equal(newest.by, "ed@x.com");
  assert.equal((await call("GET", "/publish/history/" + oldest.id, viewer)).json().live.primary, "#673ab7");

  // A waiting draft must survive the rollback.
  await call("PUT", "/theme/draft", editor, { ...THEME, primary: "#00ff00" });
  assert.equal((await call("POST", "/publish/history/" + oldest.id + "/rollback", viewer)).statusCode, 403);
  assert.equal((await call("POST", "/publish/history/" + oldest.id + "/rollback", editor)).statusCode, 200);
  const theme = (await call("GET", "/theme", editor)).json();
  assert.equal(theme.live.primary, "#673ab7");
  assert.equal(theme.draft.primary, "#00ff00");
  // The rollback is in the history too.
  assert.equal((await call("GET", "/publish/history?key=theme", editor)).json().items.length, 3);
  await app.close();
});

test("history: sign-in needed, unknown version is 404, bad id and key are 400", async () => {
  const { app, call, viewer } = await setup();
  assert.equal((await call("GET", "/publish/history")).statusCode, 401);
  assert.equal((await call("GET", "/publish/history/" + "f".repeat(24), viewer)).statusCode, 404);
  assert.equal((await call("GET", "/publish/history/nope", viewer)).statusCode, 400);
  assert.equal((await call("GET", "/publish/history?key=zzz", viewer)).statusCode, 400);
  await app.close();
});

test("backup: Owner only, restore saves drafts and publishes nothing", async () => {
  const { app, call, owner: boss, editor } = await setup();
  await call("PUT", "/theme/draft", editor, THEME);
  await call("POST", "/publish", editor);
  assert.equal((await call("GET", "/backup", editor)).statusCode, 403);
  const backup = (await call("GET", "/backup", boss)).json();
  assert.equal(backup.format, "saleproof-backup");
  assert.equal(backup.docs.find((d) => d.key === "theme").live.primary, "#673ab7");

  await call("PUT", "/theme/draft", editor, { ...THEME, primary: "#111111" });
  await call("POST", "/publish", editor);
  assert.equal((await call("POST", "/backup/restore", editor, backup)).statusCode, 403);
  assert.equal((await call("POST", "/backup/restore", boss, { ...backup, version: 2 })).statusCode, 400);
  assert.equal((await call("POST", "/backup/restore", boss, { ...backup, docs: [{ key: "users" }] })).statusCode, 400);
  const res = await call("POST", "/backup/restore", boss, backup);
  assert.deepEqual(res.json().restoredAsDrafts, ["theme"]);
  const theme = (await call("GET", "/theme", boss)).json();
  assert.equal(theme.live.primary, "#111111");
  assert.equal(theme.draft.primary, "#673ab7");
  await app.close();
});

test("overview: sign-in needed, counts waiting drafts", async () => {
  const { app, call, viewer, editor } = await setup();
  assert.equal((await call("GET", "/overview")).statusCode, 401);
  assert.equal((await call("GET", "/overview", viewer)).json().waitingToPublish, 0);
  await call("PUT", "/theme/draft", editor, THEME);
  assert.equal((await call("GET", "/overview", viewer)).json().waitingToPublish, 1);
  await app.close();
});
