import assert from "node:assert/strict";
import test from "node:test";
import {
  AtsHttpError,
  RETRY_AFTER_DEFAULT_MS,
  failureHttpSummary,
  parseRetryAfterMs,
  retryAfterMsFromError,
  shouldResumeAfterError,
  throwIfAtsHttpFailed,
} from "./atsHttp";

test("Retry-After accepts seconds and an HTTP date", () => {
  const now = Date.parse("2026-11-10T16:00:00.000Z");
  assert.equal(parseRetryAfterMs("120", now), 120_000);
  assert.equal(parseRetryAfterMs("Tue, 10 Nov 2026 16:02:00 GMT", now), 120_000);
  assert.equal(parseRetryAfterMs("", now), null);
  assert.equal(parseRetryAfterMs("soon", now), null);
});

test("a 429 response keeps Retry-After on the thrown error", () => {
  const now = Date.parse("2026-11-10T16:00:00.000Z");
  const res = new Response("slow down", { status: 429, headers: { "Retry-After": "90" } });
  assert.throws(
    () => throwIfAtsHttpFailed(res, "Greenhouse list failed", now),
    (error: unknown) => {
      assert.ok(error instanceof AtsHttpError);
      assert.equal(error.status, 429);
      assert.equal(error.retryAfterMs, 90_000);
      assert.match(error.message, /Greenhouse list failed \(429\) retry-after=90/);
      return true;
    },
  );
});

test("a 429 without Retry-After uses the default wait", () => {
  const res = new Response("slow down", { status: 429 });
  assert.throws(
    () => throwIfAtsHttpFailed(res, "Ashby list failed"),
    (error: unknown) => {
      assert.ok(error instanceof AtsHttpError);
      assert.equal(error.retryAfterMs, RETRY_AFTER_DEFAULT_MS);
      return true;
    },
  );
});

test("a timeout resumes only after the board already made progress", () => {
  assert.equal(shouldResumeAfterError("The operation was aborted due to timeout", true), true);
  assert.equal(shouldResumeAfterError("The operation was aborted due to timeout", false), false);
  assert.equal(shouldResumeAfterError("Greenhouse list failed (429) retry-after=30", true), false);
  assert.equal(shouldResumeAfterError("Greenhouse list failed (503)", true), false);
});

test("failure summary stores Retry-After for the next queue pass", () => {
  const now = Date.parse("2026-11-10T16:00:00.000Z");
  const error = new AtsHttpError("Greenhouse list failed (429) retry-after=45", 429, 45_000);
  assert.deepEqual(failureHttpSummary(error, now), {
    httpStatus: 429,
    retryAfterSeconds: 45,
    retryAfterUntil: "2026-11-10T16:00:45.000Z",
  });
  assert.equal(retryAfterMsFromError(new Error("Lever list failed (429)")), RETRY_AFTER_DEFAULT_MS);
});
