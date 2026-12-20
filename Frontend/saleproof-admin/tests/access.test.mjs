import test from "node:test";
import assert from "node:assert/strict";
import { cleanPerms, isBlocked, togglePage } from "../src/lib/access.ts";

test("cleanPerms keeps only Editor / Viewer lists of safe page paths", () => {
  assert.deepEqual(cleanPerms(null), {});
  assert.deepEqual(cleanPerms("x"), {});
  assert.deepEqual(cleanPerms({ Owner: ["/backup"], Editor: ["/media-library", "/media-library", "backup", "/A", 5, "/ok-page"] }), { Editor: ["/media-library", "/ok-page"] });
  assert.deepEqual(cleanPerms({ Viewer: "nope" }), {});
  assert.equal(cleanPerms({ Viewer: Array.from({ length: 100 }, (_, i) => "/p" + i) }).Viewer.length, 60);
});

test("isBlocked matches the page and the pages under it, for Editor and Viewer only", () => {
  const perms = { Viewer: ["/media-library"], Editor: ["/ads-manager"] };
  assert.equal(isBlocked(perms, "Viewer", "/media-library"), true);
  assert.equal(isBlocked(perms, "Viewer", "/media-library/new"), true);
  assert.equal(isBlocked(perms, "Viewer", "/media-library-2"), false);
  assert.equal(isBlocked(perms, "Editor", "/media-library"), false);
  assert.equal(isBlocked(perms, "Owner", "/media-library"), false);
  assert.equal(isBlocked({}, "Viewer", "/anything"), false);
});

test("togglePage adds and removes a page without changing the old object", () => {
  const a = { Viewer: ["/a"] };
  const b = togglePage(a, "Viewer", "/b");
  assert.deepEqual(b.Viewer, ["/a", "/b"]);
  assert.deepEqual(a.Viewer, ["/a"]);
  assert.deepEqual(togglePage(b, "Viewer", "/a").Viewer, ["/b"]);
  assert.deepEqual(togglePage({}, "Editor", "/x"), { Editor: ["/x"] });
});