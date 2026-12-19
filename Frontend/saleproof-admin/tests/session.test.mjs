import test from "node:test";
import assert from "node:assert/strict";
import { mergeUser } from "../src/lib/session.ts";

const base = { token: "t", email: "a@x.com", name: "A", role: "Editor", exp: 123 };

test("mergeUser takes the server's role and keeps token and expiry", () => {
  const next = mergeUser(base, { role: "Viewer" });
  assert.equal(next.role, "Viewer");
  assert.equal(next.token, "t");
  assert.equal(next.exp, 123);
});

test("mergeUser returns null when nothing changed or the server sent blanks", () => {
  assert.equal(mergeUser(base, { role: "Editor", name: "A", email: "a@x.com" }), null);
  assert.equal(mergeUser(base, { role: "", name: undefined }), null);
});
