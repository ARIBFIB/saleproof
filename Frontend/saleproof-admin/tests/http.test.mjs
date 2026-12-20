import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, friendlyMessage, isAuthPath, isClientError, isNetworkError, joinSignals, parseBody } from "../src/lib/http.ts";

test("friendlyMessage never leaks technical detail", () => {
  for (const s of [-1, 0, 400, 401, 403, 404, 409, 413, 429, 500, 503]) assert.match(friendlyMessage(s), /^[A-Z].*\.$/);
  assert.notEqual(friendlyMessage(0), friendlyMessage(-1));
});

test("only 4xx are client errors; timeouts and 5xx are retryable", () => {
  assert.equal(isClientError(new ApiError(404, "x")), true);
  assert.equal(isClientError(new ApiError(500, "x")), false);
  assert.equal(isClientError(new ApiError(0, "x")), false);
  assert.equal(isClientError(new Error("x")), false);
  assert.equal(isNetworkError(new ApiError(-1, "x")), true);
  assert.equal(isNetworkError(new ApiError(401, "x")), false);
});

test("parseBody handles empty, valid and broken bodies", () => {
  assert.equal(parseBody(""), undefined);
  assert.deepEqual(parseBody('{"a":1}'), { a: 1 });
  assert.throws(() => parseBody("<html>"), (e) => e instanceof ApiError && e.status === 502);
});

test("joinSignals aborts when either signal aborts", () => {
  const a = new AbortController();
  const b = new AbortController();
  const joined = joinSignals(a.signal, b.signal);
  assert.equal(joined.aborted, false);
  b.abort();
  assert.equal(joined.aborted, true);
  assert.equal(joinSignals(undefined, b.signal), b.signal);
});

test("401 on login / reset is not a session expiry", () => {
  assert.equal(isAuthPath("/auth/login"), true);
  assert.equal(isAuthPath("/auth/reset-password"), true);
  assert.equal(isAuthPath("/auth/me"), false);
});

import { detailFrom } from "../src/lib/http.ts";
import { checkNewPassword, strength } from "../src/lib/password.ts";

test("detailFrom only passes short 400 / 409 messages through", () => {
  // The backend (Nest ErrorFilter) answers { error: "..." }.
  assert.equal(detailFrom(400, '{"error":"Current password is wrong."}'), "Current password is wrong.");
  assert.equal(detailFrom(409, '{"error":"At least one active Owner is required."}'), "At least one active Owner is required.");
  assert.equal(detailFrom(404, '{"error":"Not found."}'), undefined);
  assert.equal(detailFrom(400, '{"message":"Current password is wrong."}'), "Current password is wrong.");
  assert.equal(detailFrom(400, '{"message":["a.","b."]}'), "a. b.");
  assert.equal(detailFrom(500, '{"message":"stack trace"}'), undefined);
  assert.equal(detailFrom(400, "<html>"), undefined);
  assert.equal(detailFrom(400, JSON.stringify({ message: "x".repeat(300) })), undefined);
});

test("password policy matches the backend (10 to 200)", () => {
  assert.notEqual(checkNewPassword("short", "short"), "");
  assert.notEqual(checkNewPassword("longenough1", "different11"), "");
  assert.notEqual(checkNewPassword("samepassword1", "samepassword1", "samepassword1"), "");
  assert.notEqual(checkNewPassword("x".repeat(201), "x".repeat(201)), "");
  assert.equal(checkNewPassword("longenough1", "longenough1"), "");
  assert.equal(strength("short"), 0);
  assert.equal(strength("Abcdefghij1!xyz"), 3);
});
