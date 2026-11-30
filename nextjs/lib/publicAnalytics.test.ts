import assert from "node:assert/strict";
import test from "node:test";
import { redactAnalyticsUrl, redactPageView, shouldCollectPublicAnalytics } from "./publicAnalytics";

test("public analytics runs only on the production deployment", () => {
  assert.equal(
    shouldCollectPublicAnalytics({ vercelEnv: "production", nodeEnv: "production" }),
    true,
  );
  assert.equal(
    shouldCollectPublicAnalytics({ vercelEnv: "preview", nodeEnv: "production" }),
    false,
  );
  assert.equal(
    shouldCollectPublicAnalytics({ vercelEnv: "production", staging: "1", nodeEnv: "production" }),
    false,
  );
  assert.equal(
    shouldCollectPublicAnalytics({ vercelEnv: "production", nodeEnv: "development" }),
    false,
  );
  assert.equal(shouldCollectPublicAnalytics({ nodeEnv: "production" }), false);
});

test("page views drop query strings, hashes, emails, and custom events", () => {
  assert.equal(
    redactAnalyticsUrl("https://www.careerspal.com/jobs/role?token=secret&email=a@b.com#pay"),
    "https://www.careerspal.com/jobs/role",
  );
  assert.equal(redactAnalyticsUrl("/jobs?session_id=abc&jobId=1"), "/jobs");
  assert.equal(redactAnalyticsUrl("/account/a@b.com"), null);

  const page = redactPageView({
    type: "pageview" as const,
    url: "/jobs/role?code=one",
    route: "/jobs/[slug]?code=one",
  });
  assert.deepEqual(page, {
    type: "pageview",
    url: "/jobs/role",
    route: "/jobs/[slug]",
  });
  assert.equal(redactPageView({ type: "vital", url: "/jobs?x=1" })?.url, "/jobs");
  assert.equal(redactPageView({ type: "pageview", url: "/auth?token=abc" }), null);
  assert.equal(redactPageView({ type: "pageview", url: "/dashboard/admin" }), null);
  assert.deepEqual(redactPageView({ type: "event", url: "/auth?token=abc" }), { type: "event", url: "/" });
  assert.deepEqual(redactPageView({ type: "event", url: "/jobs?session_id=abc" }), {
    type: "event",
    url: "/jobs",
  });
});
