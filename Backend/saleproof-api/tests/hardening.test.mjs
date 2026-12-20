import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.ts";
import { loadConfig, parseTrustProxy } from "../src/config.ts";

const cfg = { corsOrigins: ["http://localhost:3001"], logLevel: "silent" };
const up = { ping: async () => true };
const URI = "mongodb://localhost";
const KEY = "a".repeat(64);

test("every answer carries an x-request-id, also a 404", async () => {
  const app = await buildApp(cfg, up);
  for (const url of ["/health", "/nope"]) {
    const res = await app.inject({ url });
    assert.match(res.headers["x-request-id"], /^[0-9a-f-]{36}$/);
  }
  const a = (await app.inject({ url: "/health" })).headers["x-request-id"];
  const b = (await app.inject({ url: "/health" })).headers["x-request-id"];
  assert.notEqual(a, b);
  await app.close();
});

test("a plain request id from the caller is kept, a strange one is replaced", async () => {
  const app = await buildApp(cfg, up);
  const kept = await app.inject({ url: "/health", headers: { "x-request-id": "admin-12345678" } });
  assert.equal(kept.headers["x-request-id"], "admin-12345678");
  for (const bad of ["short", "has space in it 123", "<script>alert(1)</script>", "x".repeat(65)]) {
    const res = await app.inject({ url: "/health", headers: { "x-request-id": bad } });
    assert.notEqual(res.headers["x-request-id"], bad);
    assert.match(res.headers["x-request-id"], /^[0-9a-f-]{36}$/);
  }
  await app.close();
});

test("a server error shows its request id and none of its details", async () => {
  const app = await buildApp(cfg, up);
  app.get("/_boom", async () => {
    throw new Error("secret detail");
  });
  const res = await app.inject({ url: "/_boom" });
  assert.equal(res.statusCode, 500);
  assert.equal(res.json().error, "Something went wrong.");
  assert.equal(res.json().requestId, res.headers["x-request-id"]);
  assert.ok(!res.body.includes("secret detail"));
  await app.close();
});

test("the visitor address is not believed unless TRUST_PROXY says so", async () => {
  const ask = async (trustProxy, remoteAddress) => {
    const app = await buildApp({ ...cfg, trustProxy }, up);
    app.get("/_ip", async (req) => ({ ip: req.ip }));
    const res = await app.inject({ url: "/_ip", remoteAddress, headers: { "x-forwarded-for": "1.2.3.4" } });
    await app.close();
    return res.json().ip;
  };
  assert.equal(await ask(undefined, "10.0.0.1"), "10.0.0.1"); // default: a visitor cannot fake it
  assert.equal(await ask(["10.0.0.1"], "10.0.0.1"), "1.2.3.4"); // the proxy is on the list
  assert.equal(await ask(["uniquelocal"], "10.0.0.1"), "1.2.3.4"); // a private network counts as a proxy
  assert.equal(await ask(["10.0.0.1"], "9.9.9.9"), "9.9.9.9"); // not on the list: header ignored
});

test("an address a visitor adds in front of the proxy's own is ignored", async () => {
  const app = await buildApp({ ...cfg, trustProxy: ["10.0.0.1"] }, up);
  app.get("/_ip", async (req) => ({ ip: req.ip }));
  const res = await app.inject({ url: "/_ip", remoteAddress: "10.0.0.1", headers: { "x-forwarded-for": "6.6.6.6, 1.2.3.4" } });
  assert.equal(res.json().ip, "1.2.3.4"); // the proxy added 1.2.3.4 last; 6.6.6.6 was typed by the visitor
  await app.close();
});

test("TRUST_PROXY is read strictly", () => {
  assert.equal(parseTrustProxy(undefined), false);
  assert.equal(parseTrustProxy(""), false);
  assert.equal(parseTrustProxy("false"), false);
  assert.equal(parseTrustProxy("0"), false);
  assert.deepEqual(parseTrustProxy("127.0.0.1, 10.0.0.0/8"), ["127.0.0.1", "10.0.0.0/8"]);
  assert.deepEqual(parseTrustProxy("loopback"), ["loopback"]);
  assert.deepEqual(parseTrustProxy("::1, fd00::/8"), ["::1", "fd00::/8"]);
  for (const bad of ["true", "TRUE", "1", "2", "11", "-1", "1.5", "nginx", "10.0.0.1;rm", "127.0.0.1,,x y", "10.0.0.0/33", "10.0.0.0/8/1", "::1/129"]) {
    assert.throws(() => parseTrustProxy(bad), undefined, bad);
  }
  assert.equal(loadConfig({ MONGODB_URI: URI }).trustProxy, false);
  assert.deepEqual(loadConfig({ MONGODB_URI: URI, TRUST_PROXY: "loopback" }).trustProxy, ["loopback"]);
  assert.throws(() => loadConfig({ MONGODB_URI: URI, TRUST_PROXY: "true" }));
  assert.throws(() => loadConfig({ MONGODB_URI: URI, TRUST_PROXY: "1" }));
});

test("production refuses to start half set up, your own PC does not", () => {
  const prod = { MONGODB_URI: URI, NODE_ENV: "production" };
  const full = { ...prod, SECRETS_KEY: KEY, CORS_ORIGINS: "https://admin.example.com" };
  assert.equal(loadConfig({ MONGODB_URI: URI }).production, false); // local: nothing extra is needed
  assert.throws(() => loadConfig(prod), /SECRETS_KEY/);
  assert.throws(() => loadConfig({ ...prod, CORS_ORIGINS: "https://a.example.com" }), /SECRETS_KEY/);
  assert.throws(() => loadConfig({ ...prod, SECRETS_KEY: KEY }), /CORS_ORIGINS/);
  assert.throws(() => loadConfig({ ...full, CORS_ORIGINS: "*" }), /CORS_ORIGINS/);
  assert.throws(() => loadConfig({ ...full, SECRETS_KEY: "abc" }), /SECRETS_KEY/);
  assert.equal(loadConfig(full).production, true);
});
