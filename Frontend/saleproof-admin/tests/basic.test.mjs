import test from "node:test";
import assert from "node:assert/strict";
import { checkSub, slugify } from "../src/lib/shops.ts";

test("slugify makes a safe subdomain", () => {
  assert.equal(slugify("  Ali Traders & Co.  "), "ali-traders-co");
});

test("checkSub refuses short, reserved, bad and taken names", () => {
  const shops = [{ sub: "ali-traders" }];
  for (const bad of ["ab", "admin", "-abc", "Abc", "ali-traders"]) assert.notEqual(checkSub(bad, shops), "", bad);
  assert.equal(checkSub("new-shop", shops), "");
});