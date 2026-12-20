import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { KIND_IDS } from "../src/site/kinds.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memorySite } from "./helpers/siteMemory.mjs";
import { memoryShops } from "./helpers/shopMemory.mjs";
import { memoryDatasets } from "./helpers/dataMemory.mjs";
import { memoryDownloads, memoryFiles, memoryMedia } from "./helpers/fileMemory.mjs";

// Wraps one store method: it records when it starts and ends, and takes a little time.
function slow(log, name, owner_, method) {
  return async (...args) => {
    log.push("start " + name);
    await new Promise((resolve) => setTimeout(resolve, 25));
    const value = await owner_[method](...args);
    log.push("end " + name);
    return value;
  };
}

test("overview: every count is asked at the same time, the answer is the same", async () => {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([await owner({ id: "a".repeat(24) }), { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash }]);
  const shops = memoryShops();
  const datasets = memoryDatasets();
  const downloads = memoryDownloads();
  const media = memoryMedia();
  const site = memorySite();
  const log = [];
  const app = await buildApp(
    { corsOrigins: [], logLevel: "silent" },
    {
      ping: async () => true,
      store: mem.store,
      admin: mem.store,
      shops: { ...shops.store, countByStatus: slow(log, "shops", shops.store, "countByStatus") },
      datasets: { ...datasets.store, stats: slow(log, "datasets", datasets.store, "stats") },
      downloads: { ...downloads.store, stats: slow(log, "downloads", downloads.store, "stats") },
      media: { ...media.store, stats: slow(log, "media", media.store, "stats") },
      files: memoryFiles().store,
      site: { ...site.store, getDoc: slow(log, "doc", site.store, "getDoc") },
    },
  );
  const token = "t-" + "b".repeat(30);
  mem.sessions.set(sha(token), { userId: "b".repeat(24), expiresAt: new Date(Date.now() + 60000) });
  const res = await app.inject({ method: "GET", url: "/overview", headers: { authorization: "Bearer " + token } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.json()), ["shops", "datasets", "media", "downloads", "waitingToPublish"]);
  assert.equal(res.json().waitingToPublish, 0);

  const starts = log.filter((l) => l.startsWith("start"));
  assert.equal(starts.length, 4 + KIND_IDS.length, "every count and every settings page was read once");
  const lastStart = log.map((l, i) => (l.startsWith("start") ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  const firstEnd = log.findIndex((l) => l.startsWith("end"));
  assert.ok(firstEnd > lastStart, "all reads started before the first one finished");
  await app.close();
});