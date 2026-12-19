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
