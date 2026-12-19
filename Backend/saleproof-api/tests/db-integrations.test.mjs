// Real database test for Integrations. Skipped in "npm test". Run with:  npm run test:db
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { decryptSecret } from "../src/integrations/secrets.ts";
import { ensureIntegrationIndexes, IntegrationModel, mongoIntegrationStore } from "../src/integrations/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
const KEY = randomBytes(32);
let app;
let h;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureIntegrationIndexes();
  await User.create({ email: "ow@test.com", name: "Ow", role: "Owner", active: true, passwordHash: await hashPassword("owner-password-1") });
  app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: pingDb, store: mongoStore, admin: mongoStore, integrations: mongoIntegrationStore, secretsKey: KEY });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ow@test.com", password: "owner-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  await app.close();
  for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name);
  await closeDb();
});

const call = (method, url, payload) => app.inject({ method, url, headers: h, payload });

test("database integrations: save, secret encrypted in the collection, keep on empty, delete", { skip }, async () => {
  assert.ok(Object.keys(await IntegrationModel.collection.indexInformation()).includes("serviceId_1"));
  const body = { enabled: true, values: { mode: "test", secret: "sk_test_REAL" }, secretKeys: ["secret"] };
  assert.equal((await call("PUT", "/integrations/stripe", body)).statusCode, 200);
  const raw = await IntegrationModel.collection.findOne({ serviceId: "stripe" });
  assert.ok(!JSON.stringify(raw).includes("sk_test_REAL"), "plain secret is not in the database");
  assert.equal(decryptSecret(KEY, raw.values.secret), "sk_test_REAL");
  await call("PUT", "/integrations/stripe", { ...body, values: { mode: "live", secret: "" } });
  const again = await IntegrationModel.collection.findOne({ serviceId: "stripe" });
  assert.equal(again.values.mode, "live");
  assert.equal(decryptSecret(KEY, again.values.secret), "sk_test_REAL");
  const list = (await call("GET", "/integrations")).json();
  assert.equal(list.count, 1);
  assert.deepEqual(list.items[0].secretsSet, ["secret"]);
  assert.equal((await call("DELETE", "/integrations/stripe")).statusCode, 204);
  assert.equal((await call("GET", "/integrations")).json().count, 0);
});