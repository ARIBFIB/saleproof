import test from "node:test";
import assert from "node:assert/strict";
import { INTEGRATIONS_PATH, baseDraft, hasNewSecret, integrationPath, isChanged, missingRequired, putBody, statusOf } from "../src/lib/integrationsApi.ts";
import { SERVICES } from "../src/lib/integrations.ts";

const stripe = SERVICES.find((s) => s.id === "stripe");
const rec = {
  id: "stripe",
  enabled: true,
  values: { mode: "test", publishable: "pk_test_1" },
  secretsSet: ["secret"],
  updatedAt: "2026-12-20T10:00:00Z",
  updatedBy: "a@b.c",
};

test("paths match the backend routes", () => {
  assert.equal(INTEGRATIONS_PATH, "/integrations");
  assert.equal(integrationPath("google-login"), "/integrations/google-login");
});

test("a saved secret counts as filled even though the screen never sees it", () => {
  assert.deepEqual(missingRequired(stripe, baseDraft(rec), rec), []);
  assert.equal(statusOf(stripe, baseDraft(rec), rec), "Configured");
  assert.deepEqual(missingRequired(stripe, baseDraft(), undefined), ["Mode", "Publishable key", "Secret key"]);
  assert.equal(statusOf(stripe, baseDraft(), undefined), "Not set");
  assert.equal(statusOf(stripe, { enabled: false, values: { mode: "test" } }, undefined), "Partly filled");
});

test("isChanged: nothing typed means no change, a typed secret or other value does", () => {
  assert.equal(isChanged(stripe, baseDraft(rec), rec), false);
  assert.equal(isChanged(stripe, { ...baseDraft(rec), enabled: false }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, publishable: "pk_test_2" } }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, secret: "sk_test_9" } }, rec), true);
  assert.equal(isChanged(stripe, { enabled: true, values: { ...rec.values, secret: "   " } }, rec), false);
});

test("putBody sends a secret only when typed and always lists the secret fields", () => {
  const keep = putBody(stripe, baseDraft(rec));
  assert.deepEqual(keep, { enabled: true, values: { mode: "test", publishable: "pk_test_1" }, secretKeys: ["secret", "webhook"] });
  const next = putBody(stripe, { enabled: true, values: { ...rec.values, secret: " sk_new " } });
  assert.equal(next.values.secret, "sk_new");
  assert.equal(hasNewSecret(stripe, baseDraft(rec)), false);
  assert.equal(hasNewSecret(stripe, { enabled: true, values: { secret: "x" } }), true);
});
