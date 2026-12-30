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
      userAgent: "Mozilla/5.0 spoofed",
      utmSource: "LinkedIn",
      extra: { from: "jobs_top", email: "a@b.com", purpose: "board_access" },
    }),
  );
  assert.deepEqual(payload, {
    event: "premium_click",
    path: "/jobs",
    referrer: "https://www.google.com/search",
    sessionId: "sid",
    utmSource: "linkedin",
    utmMedium: "",
    utmCampaign: "",
    extra: { from: "jobs_top", purpose: "board_access" },
  });
});

test("unknown analytics event names are dropped", () => {
  assert.equal(readTrackBody(JSON.stringify({ event: "checkout_paid", path: "/", sessionId: "sid-12345" })), null);
});

test("signup modal views are kept", () => {
  const payload = readTrackBody(
    JSON.stringify({
      event: "signup_modal_view",
      path: "/",
      sessionId: "sid-12345",
      extra: { from: "home" },
    }),
  );
  assert.equal(payload?.event, "signup_modal_view");
  assert.deepEqual(payload?.extra, { from: "home" });
});

test("compass popup events are kept", () => {
  for (const event of [
    "compass_popup_view",
    "compass_popup_close",
    "compass_popup_click",
    "compass_popup_complete",
    "compass_popup_signup",
  ]) {
    const payload = readTrackBody(
      JSON.stringify({
        event,
        path: "/jobs/revenue-operations-manager--abc",
        sessionId: "sid-12345",
        extra: { from: event === "compass_popup_view" ? "job" : "compass_popup" },
      }),
    );
    assert.equal(payload?.event, event);
  }
});

test("premium sales funnel events are kept", () => {
  for (const event of ["offer_view", "plan_select", "offer_expiry", "checkout_started", "purchase", "continue_free"]) {
    const payload = readTrackBody(
      JSON.stringify({
        event,
        path: "/onboard/premium",
        sessionId: "sid-12345",
        extra: { from: "onboard", purpose: "year" },
      }),
    );
    assert.equal(payload?.event, event);
  }
});

test("a missing event name is a page view", () => {
  const payload = readTrackBody(JSON.stringify({ path: "/", sessionId: "sid-12345" }));
  assert.equal(payload?.event, "page_view");
});
