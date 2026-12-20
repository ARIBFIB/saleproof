import test from "node:test";
import assert from "node:assert/strict";
import { csrfHeader } from "../src/lib/http.ts";
import { COOKIE_TOKEN, withoutSecret } from "../src/lib/session.ts";

test("csrfHeader is added only to requests that change something", () => {
  assert.deepEqual(csrfHeader(), {});
  assert.deepEqual(csrfHeader("get"), {});
  assert.deepEqual(csrfHeader("HEAD"), {});
  for (const m of ["POST", "put", "PATCH", "DELETE"]) assert.deepEqual(csrfHeader(m), { "x-sp-csrf": "1" });
});

test("withoutSecret removes a real token and leaves the marker and demo alone", () => {
  const s = { token: "real-secret-token", email: "a@x.com", name: "A", role: "Owner", exp: 1 };
  const clean = withoutSecret(s);
  assert.equal(clean?.token, COOKIE_TOKEN);
  assert.equal(clean?.email, "a@x.com");
  assert.equal(clean?.exp, 1);
  assert.equal(withoutSecret({ ...s, token: COOKIE_TOKEN }), null);
  assert.equal(withoutSecret({ ...s, token: "demo" }), null);
});
