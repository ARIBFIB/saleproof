import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { buildApp } from "../src/app.ts";
import { sha } from "../src/auth/session.ts";
import { decryptSecret, encryptSecret, parseSecretsKey } from "../src/integrations/secrets.ts";
import { memoryStore, owner } from "./helpers/memoryStore.mjs";
import { memoryIntegrations } from "./helpers/integrationMemory.mjs";

const KEY = randomBytes(32);

async function setup(secretsKey = KEY) {
  const hash = (await owner()).passwordHash;
  const mem = await memoryStore([
    await owner({ id: "a".repeat(24) }),
    { id: "b".repeat(24), email: "ed@x.com", name: "Ed", role: "Editor", passwordHash: hash },
  ]);
  const ints = memoryIntegrations();
  const app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: async () => true, store: mem.store, admin: mem.store, integrations: ints.store, secretsKey });
  const as = (id) => {
    const token = "t-" + id[0].repeat(30);
    mem.sessions.set(sha(token), { userId: id, expiresAt: new Date(Date.now() + 60000) });
    return { authorization: "Bearer " + token };
  };
  const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
  return { app, call, ints, owner: as("a".repeat(24)), editor: as("b".repeat(24)) };
}

const STRIPE = { enabled: true, values: { mode: "test", publishable: "pk_test_1", secret: "sk_test_SECRET" }, secretKeys: ["secret"] };

test("secrets: encrypt / decrypt, wrong key and changed text fail, key parsing", () => {
  const packed = encryptSecret(KEY, "sk_live_abc");
  assert.ok(packed.startsWith("v1:"));
  assert.notEqual(packed, encryptSecret(KEY, "sk_live_abc"), "new random iv every time");
  assert.equal(decryptSecret(KEY, packed), "sk_live_abc");
  assert.throws(() => decryptSecret(randomBytes(32), packed));
  const parts = packed.split(":");
  parts[3] = Buffer.from("tampered").toString("base64");
  assert.throws(() => decryptSecret(KEY, parts.join(":")));
  assert.equal(parseSecretsKey(undefined), null);
  assert.equal(parseSecretsKey("  "), null);
  assert.equal(parseSecretsKey(KEY.toString("hex")).length, 32);
  assert.equal(parseSecretsKey(KEY.toString("base64")).length, 32);
  assert.throws(() => parseSecretsKey("too-short"));
});

test("integrations: Owner only, sign-in checked first", async () => {
  const { app, call, editor } = await setup();
  assert.equal((await call("GET", "/integrations")).statusCode, 401);
  assert.equal((await call("PUT", "/integrations/stripe", {}, { nonsense: 1 })).statusCode, 401);
  assert.equal((await call("GET", "/integrations", editor)).statusCode, 403);
  assert.equal((await call("PUT", "/integrations/stripe", editor, STRIPE)).statusCode, 403);
  assert.equal((await call("DELETE", "/integrations/stripe", editor)).statusCode, 403);
  await app.close();
});

test("integrations: secret is stored encrypted and never sent back; empty keeps it", async () => {
  const { app, call, ints, owner: o } = await setup();
  assert.deepEqual((await call("GET", "/integrations", o)).json(), { items: [], count: 0, canSaveSecrets: true });
  const put = await call("PUT", "/integrations/stripe", o, STRIPE);
  assert.equal(put.statusCode, 200);
  assert.deepEqual(put.json().values, { mode: "test", publishable: "pk_test_1" });
  assert.deepEqual(put.json().secretsSet, ["secret"]);
  assert.ok(!JSON.stringify(put.json()).includes("SECRET"));
  const row = ints.rows.get("stripe");
  assert.ok(row.values.secret.startsWith("v1:"));
  assert.equal(decryptSecret(KEY, row.values.secret), "sk_test_SECRET");
  assert.ok(!JSON.stringify((await call("GET", "/integrations", o)).json()).includes("SECRET"));
  // edit another field, leave the secret box empty
  const again = await call("PUT", "/integrations/stripe", o, { enabled: false, values: { mode: "live", publishable: "pk_live_9", secret: "" }, secretKeys: ["secret"] });
  assert.equal(again.json().enabled, false);
  assert.equal(again.json().values.mode, "live");
  assert.deepEqual(again.json().secretsSet, ["secret"]);
  assert.equal(decryptSecret(KEY, ints.rows.get("stripe").values.secret), "sk_test_SECRET", "old secret kept");
  // field missing from the form altogether also keeps it
  await call("PUT", "/integrations/stripe", o, { enabled: true, values: { mode: "live" }, secretKeys: ["secret"] });
  assert.equal(decryptSecret(KEY, ints.rows.get("stripe").values.secret), "sk_test_SECRET");
  // a new secret replaces it; a normal field emptied is dropped
  await call("PUT", "/integrations/stripe", o, { enabled: true, values: { mode: "live", publishable: "", secret: "sk_live_NEW" }, secretKeys: ["secret"] });
  assert.equal(decryptSecret(KEY, ints.rows.get("stripe").values.secret), "sk_live_NEW");
  assert.equal(ints.rows.get("stripe").values.publishable, undefined);
  assert.equal((await call("GET", "/integrations", o)).json().count, 1);
  assert.equal((await call("DELETE", "/integrations/stripe", o)).statusCode, 204);
  assert.equal((await call("DELETE", "/integrations/stripe", o)).statusCode, 404);
  await app.close();
});

test("integrations: without SECRETS_KEY plain fields save, secrets are refused (503)", async () => {
  const { app, call, ints, owner: o } = await setup(null);
  assert.equal((await call("GET", "/integrations", o)).json().canSaveSecrets, false);
  assert.equal((await call("PUT", "/integrations/stripe", o, STRIPE)).statusCode, 503);
  assert.equal(ints.rows.size, 0, "nothing was saved");
  const ok = await call("PUT", "/integrations/cod", o, { enabled: true, values: { text: "Pay on delivery" } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().values.text, "Pay on delivery");
  await app.close();
});

test("integrations: bad input is refused", async () => {
  const { app, call, owner: o } = await setup();
  assert.equal((await call("PUT", "/integrations/Bad_Id", o, STRIPE)).statusCode, 400);
  assert.equal((await call("PUT", "/integrations/stripe", o, { enabled: "yes", values: {} })).statusCode, 400);
  assert.equal((await call("PUT", "/integrations/stripe", o, { enabled: true, values: { "$bad": "x" } })).statusCode, 400);
  assert.equal((await call("PUT", "/integrations/stripe", o, { enabled: true, values: { a: { x: 1 } } })).statusCode, 400);
  assert.equal((await call("PUT", "/integrations/stripe", o, { enabled: true, values: {}, extra: 1 })).statusCode, 400);
  await app.close();
});