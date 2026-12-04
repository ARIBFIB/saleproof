import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";

const cfg = { corsOrigins: ["http://localhost:3001"], logLevel: "silent" };

test("health is 200 with a database and 503 without", async () => {
  for (const [up, code] of [[true, 200], [false, 503]]) {
    const app = await buildApp(cfg, { ping: async () => up });
    const res = await app.inject({ url: "/health" });
    assert.equal(res.statusCode, code);
    assert.equal(res.json().ok, up);
    await app.close();
  }
});

test("unknown address is 404, other sites get no CORS permission", async () => {
  const app = await buildApp(cfg, { ping: async () => true });
  assert.equal((await app.inject({ url: "/nope" })).statusCode, 404);
  const res = await app.inject({ url: "/health", headers: { origin: "https://evil.example" } });
  assert.equal(res.headers["access-control-allow-origin"], undefined);
  await app.close();
});

test("config refuses a missing or unfinished connection string", () => {
  assert.throws(() => loadConfig({}));
  assert.throws(() => loadConfig({ MONGODB_URI: "mongodb+srv://u:<password>@x.mongodb.net" }));
  assert.equal(loadConfig({ MONGODB_URI: "mongodb://localhost" }).port, 4000);
});
