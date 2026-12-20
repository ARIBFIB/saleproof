import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";

const cfg = { corsOrigins: [], logLevel: "silent" };

test("rate limit: RATE_LIMIT_MAX sets how many requests a minute one address may make", async () => {
  process.env.RATE_LIMIT_MAX = "2";
  try {
    const app = await buildApp(cfg, { ping: async () => true });
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await app.inject({ url: "/health" })).statusCode);
    assert.deepEqual(codes, [200, 200, 429, 429]);
    await app.close();
  } finally {
    delete process.env.RATE_LIMIT_MAX;
  }
});

test("rate limit: a wrong RATE_LIMIT_MAX falls back to 200", async () => {
  process.env.RATE_LIMIT_MAX = "lots";
  try {
    const app = await buildApp(cfg, { ping: async () => true });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await app.inject({ url: "/health" })).statusCode);
    assert.deepEqual(codes, [200, 200, 200, 200, 200]);
    await app.close();
  } finally {
    delete process.env.RATE_LIMIT_MAX;
  }
});