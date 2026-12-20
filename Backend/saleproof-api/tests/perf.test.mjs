import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import Fastify from "fastify";
import { buildApp } from "../src/app.ts";
import { intFrom } from "../src/envNumber.ts";
import { perfOptions, registerPerformance } from "../src/http/performance.ts";

const cfg = { corsOrigins: ["http://localhost:3001"], logLevel: "silent" };

test("intFrom keeps a good number and falls back on a bad one", () => {
  assert.equal(intFrom("30", 20, 1, 200), 30);
  assert.equal(intFrom(undefined, 20, 1, 200), 20);
  assert.equal(intFrom("", 20, 1, 200), 20);
  assert.equal(intFrom("abc", 20, 1, 200), 20);
  assert.equal(intFrom("1.5", 20, 1, 200), 20);
  assert.equal(intFrom("0", 20, 1, 200), 20);
  assert.equal(intFrom("999", 20, 1, 200), 20);
});

test("perfOptions has safe defaults and reads .env values", () => {
  const d = perfOptions({});
  assert.equal(d.maxEventLoopDelayMs, 1000);
  assert.equal(d.maxHeapMb, 1536);
  assert.equal(d.retryAfterSeconds, 5);
  const c = perfOptions({ MAX_EVENT_LOOP_DELAY_MS: "250", MAX_HEAP_MB: "0", RETRY_AFTER_SECONDS: "9" });
  assert.deepEqual([c.maxEventLoopDelayMs, c.maxHeapMb, c.retryAfterSeconds], [250, 0, 9]);
});

test("big text answers are gzipped, small ones and clients without gzip are left alone", async () => {
  const app = await buildApp(cfg, { ping: async () => true });
  const big = { rows: Array.from({ length: 500 }, (_, i) => ({ id: i, name: "item number " + i })) };
  app.get("/t/big", async () => big);
  app.get("/t/small", async () => ({ ok: true }));

  const zipped = await app.inject({ url: "/t/big", headers: { "accept-encoding": "gzip" } });
  assert.equal(zipped.statusCode, 200);
  assert.equal(zipped.headers["content-encoding"], "gzip");
  assert.deepEqual(JSON.parse(zlib.gunzipSync(zipped.rawPayload).toString()), big);
  assert.ok(zipped.rawPayload.length < JSON.stringify(big).length / 3, "gzip should make it much smaller");

  const plain = await app.inject({ url: "/t/big", headers: { "accept-encoding": "identity" } });
  assert.equal(plain.headers["content-encoding"], undefined);
  assert.deepEqual(plain.json(), big);

  const small = await app.inject({ url: "/t/small", headers: { "accept-encoding": "gzip" } });
  assert.equal(small.headers["content-encoding"], undefined);
  assert.deepEqual(small.json(), { ok: true });
  await app.close();
});

test("a busy server says 503 with Retry-After, but /health still answers", async () => {
  const app = Fastify();
  // 1 MB of memory is always "too much", so the server counts as busy.
  await registerPerformance(app, { maxEventLoopDelayMs: 0, maxHeapMb: 1, retryAfterSeconds: 7, sampleIntervalMs: 10 });
  app.get("/health", async () => ({ ok: true }));
  app.get("/x", async () => ({ ok: true }));
  await app.ready();
  await new Promise((resolve) => setTimeout(resolve, 150));

  const busy = await app.inject({ url: "/x" });
  assert.equal(busy.statusCode, 503);
  assert.equal(busy.headers["retry-after"], "7");
  assert.match(busy.json().error, /busy/);
  assert.equal((await app.inject({ url: "/health" })).statusCode, 200);
  await app.close();
});

test("an idle server with the default limits is not busy", async () => {
  const app = Fastify();
  await registerPerformance(app, perfOptions({}));
  app.get("/x", async () => ({ ok: true }));
  assert.equal((await app.inject({ url: "/x" })).statusCode, 200);
  await app.close();
});