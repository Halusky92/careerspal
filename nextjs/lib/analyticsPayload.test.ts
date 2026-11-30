import assert from "node:assert/strict";
import test from "node:test";
import { readTrackBody } from "./analyticsPayload";

test("empty and broken analytics bodies are dropped", () => {
  assert.equal(readTrackBody(""), null);
  assert.equal(readTrackBody("   "), null);
  assert.equal(readTrackBody("{"), null);
});

test("internal analytics keeps the path and drops the query string", () => {
  const payload = readTrackBody(
    JSON.stringify({
      event: "premium_click",
      path: "/jobs?token=secret&email=a@b.com",
      referrer: "https://www.google.com/search?q=secret",
      sessionId: "sid",
      extra: { from: "jobs_top", email: "a@b.com", purpose: "board_access" },
    }),
  );
  assert.deepEqual(payload, {
    event: "premium_click",
    path: "/jobs",
    referrer: "https://www.google.com/search",
    sessionId: "sid",
    userAgent: "",
    extra: { from: "jobs_top", purpose: "board_access" },
  });
});
