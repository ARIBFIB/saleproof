// Real database test for content, theme and publish. Skipped in "npm test". Run with:  npm run test:db
// Uses a throw-away database (saleproof_test_xxxx) and deletes it at the end.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/auth/password.ts";
import { ensureIndexes, mongoStore, User } from "../src/auth/mongoStore.ts";
import { loadConfig } from "../src/config.ts";
import { closeDb, connectDb, pingDb } from "../src/db.ts";
import { ensureSiteIndexes, mongoSiteStore, SiteDocModel } from "../src/site/mongoStore.ts";

const skip = process.env.RUN_DB_TEST !== "1" ? "set RUN_DB_TEST=1 (use: npm run test:db)" : false;
const dbName = "saleproof_test_" + randomBytes(4).toString("hex");
const THEME = { primary: "#673ab7", radius: 12, font: "sans", mode: "system", logo: null };
let app;
let h;

before(async () => {
  if (skip) return;
  await connectDb(loadConfig({ ...process.env, MONGODB_DB: dbName }));
  await ensureIndexes();
  await ensureSiteIndexes();
  await User.create({ email: "ed@test.com", name: "Ed", role: "Editor", active: true, passwordHash: await hashPassword("editor-password-1") });
  app = await buildApp({ corsOrigins: [], logLevel: "silent" }, { ping: pingDb, store: mongoStore, admin: mongoStore, site: mongoSiteStore });
  const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "ed@test.com", password: "editor-password-1" } });
  h = { authorization: "Bearer " + res.json().token };
});

after(async () => {
  if (skip) return;
  await app.close();
  for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.dropCollection(c.name); // Atlas read/write users may not dropDatabase
  await closeDb();
});

const call = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

test("database site: content with dotted keys and Urdu survives a round trip and publishes", { skip }, async () => {
  assert.ok(Object.keys(await SiteDocModel.collection.indexInformation()).includes("key_1"));
  const entries = { "nav.home": { en: "Home", ur: "\u06c1\u0648\u0645" }, "billing.udhaar": { en: "Udhaar", ur: "\u0627\u062f\u06be\u0627\u0631" }, "footer.help": { en: "Need help?", ur: "" } };
  assert.deepEqual((await call("PUT", "/content/draft", h, { entries })).json().draft, entries);
  assert.deepEqual((await call("GET", "/content", h)).json().draft, entries);
  const raw = await SiteDocModel.collection.findOne({ key: "content" });
  assert.ok(Array.isArray(raw.draft), "stored as a list, not as dotted field names");
  assert.deepEqual((await call("POST", "/publish", h)).json(), { published: ["content"] });
  const c = (await call("GET", "/content", h)).json();
  assert.deepEqual(c.live, entries);
  assert.equal(c.hasDraft, false);
  await call("PUT", "/content/draft", h, { entries: { "nav.home": { en: "Start", ur: "\u0634\u0631\u0648\u0639" } } });
  await call("POST", "/publish", h, { scopes: ["content"] });
  const merged = (await call("GET", "/content", h)).json().live;
  assert.equal(merged["nav.home"].en, "Start");
  assert.equal(merged["billing.udhaar"].ur, "\u0627\u062f\u06be\u0627\u0631");
});

test("database site: theme draft / publish / discard, rev guard", { skip }, async () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  assert.deepEqual((await call("PUT", "/theme/draft", h, { ...THEME, logo: PNG })).json().draft.logo, PNG);
  assert.equal((await call("PUT", "/theme/draft", h, THEME)).json().draft.logo, null);
  assert.deepEqual((await call("GET", "/publish/pending", h)).json().items, [{ id: "theme", title: "Theme settings updated", meta: "Theme Manager - colors, font, logo" }]);
  assert.deepEqual((await call("POST", "/publish", h)).json(), { published: ["theme"] });
  assert.deepEqual((await call("GET", "/theme", h)).json().live, THEME);
  await call("PUT", "/theme/draft", h, { ...THEME, mode: "dark" });
  assert.deepEqual((await call("POST", "/publish/discard", h)).json(), { discarded: ["theme"] });
  assert.equal((await call("GET", "/theme", h)).json().draft, null);
  const doc = await mongoSiteStore.getDoc("theme");
  assert.equal(await mongoSiteStore.publish("theme", doc.rev - 1, THEME, "x"), null, "old rev cannot publish");
  assert.equal((await call("POST", "/publish", h)).statusCode, 409, "nothing waiting");
});
