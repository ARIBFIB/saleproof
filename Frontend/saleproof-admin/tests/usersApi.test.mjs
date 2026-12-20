import test from "node:test";
import assert from "node:assert/strict";
import { changedFields, errorText, linkUrl, usersPath } from "../src/lib/usersApi.ts";

test("usersPath builds a safe query", () => {
  assert.equal(usersPath(1, "", "All"), "/admin/users?page=1&limit=20&sort=name");
  assert.equal(usersPath(3, "  sara k&x=1 ", "Invited"), "/admin/users?page=3&limit=20&sort=name&search=sara+k%26x%3D1&status=invited");
  assert.equal(usersPath(0, "", "Disabled"), "/admin/users?page=1&limit=20&sort=name&status=disabled");
});

test("linkUrl points at the reset page and encodes the token", () => {
  assert.equal(linkUrl("https://admin.example.com/", "a_b-c"), "https://admin.example.com/reset-password?token=a_b-c");
  assert.equal(linkUrl("http://localhost:3001", "a b"), "http://localhost:3001/reset-password?token=a%20b");
});

test("errorText prefers the server's sentence", () => {
  const withDetail = Object.assign(new Error("generic"), { detail: "At least one active Owner is required." });
  assert.equal(errorText(withDetail), "At least one active Owner is required.");
  assert.equal(errorText(new Error("generic")), "generic");
  assert.equal(errorText("oops"), "Something went wrong. Try again.");
});

test("changedFields keeps only what changed", () => {
  assert.deepEqual(changedFields({ name: "A", role: "Editor" }, { name: "A", role: "Viewer" }), { role: "Viewer" });
  assert.deepEqual(changedFields({ name: "A", role: "Editor" }, { name: "A", role: "Editor" }), {});
});
