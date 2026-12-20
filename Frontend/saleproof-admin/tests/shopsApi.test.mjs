import test from "node:test";
import assert from "node:assert/strict";
import { cityForApi, checkSubPath, shopsPath } from "../src/lib/shopsApi.ts";

test("shopsPath builds the list address with paging, search and status", () => {
  assert.equal(shopsPath(1, "", "All"), "/shops?page=1&limit=20&sort=-createdAt");
  assert.equal(shopsPath(3, " ali ", "Live"), "/shops?page=3&limit=20&sort=-createdAt&search=ali&status=live");
  assert.equal(shopsPath(0, "", "Paused"), "/shops?page=1&limit=20&sort=-createdAt&status=paused");
  assert.equal(shopsPath(2, "a&b", "All", 5), "/shops?page=2&limit=5&sort=-createdAt&search=a%26b");
});

test("checkSubPath lowercases the name and skips exceptId when there is none", () => {
  assert.equal(checkSubPath(" Ali-Traders ", null), "/shops/check-sub?sub=ali-traders");
  assert.equal(checkSubPath("ali", "abc"), "/shops/check-sub?sub=ali&exceptId=abc");
});

test("cityForApi turns the dash into an empty city", () => {
  assert.equal(cityForApi("-"), "");
  assert.equal(cityForApi("  Lahore "), "Lahore");
});