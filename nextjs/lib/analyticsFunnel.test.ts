import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFunnel,
  conversionRate,
  countByCountry,
  countBySource,
  firstSeenFromPageViews,
  periodVisitorCounts,
  splitMethodLogs,
  uniqueCount,
} from "./analyticsFunnel";
import { ANALYTICS_METHOD } from "./analyticsMethod";

const view = (
  created_at: string,
  visitorKey: string,
  extra?: { source?: string; country?: string; method?: string },
) => ({
  created_at,
  action: "page_view",
  metadata: {
    visitorKey,
    method: extra && "method" in extra ? extra.method : ANALYTICS_METHOD,
    source: extra?.source,
    country: extra?.country,
  },
});

test("unique, new, and returning visitors are not the same number", () => {
  const logs = [
    view("2026-12-20T10:00:00.000Z", "old"),
    view("2026-12-22T10:00:00.000Z", "old"),
    view("2026-12-22T11:00:00.000Z", "old"),
    view("2026-12-22T12:00:00.000Z", "fresh"),
  ];
  const firstSeen = firstSeenFromPageViews(logs);
  const today = periodVisitorCounts(logs, firstSeen, "2026-12-22T00:00:00.000Z", "2026-12-23T00:00:00.000Z");
  assert.equal(today.totalViews, 3);
  assert.equal(today.uniqueVisitors, 2);
  assert.equal(today.newVisitors, 1);
  assert.equal(today.returningVisitors, 1);
});

test("the same visitor is counted once even after several page views", () => {
  const logs = [
    view("2026-12-22T10:00:00.000Z", "a"),
    view("2026-12-22T10:05:00.000Z", "a"),
    view("2026-12-22T10:06:00.000Z", "a"),
  ];
  assert.equal(uniqueCount(logs), 1);
});

test("funnel keeps event counts apart from unique people and allows pay without Apply", () => {
  const funnel = buildFunnel({
    visits: [view("2026-12-22T10:00:00.000Z", "a"), view("2026-12-22T10:01:00.000Z", "a")],
    jobViews: [{ created_at: "2026-12-22T10:02:00.000Z", metadata: { visitorKey: "a", method: ANALYTICS_METHOD } }],
    signupStarted: [],
    signupCompleted: [],
    applyClicks: [],
    checkoutStarted: [{ created_at: "2026-12-22T10:03:00.000Z", metadata: { visitorKey: "a", method: ANALYTICS_METHOD } }],
    paid: [
      {
        created_at: "2026-12-22T10:04:00.000Z",
        action: "board_access_paid",
        metadata: { stripeSessionId: "cs_test_1", profileId: "p1", method: ANALYTICS_METHOD },
      },
      {
        created_at: "2026-12-22T10:05:00.000Z",
        action: "payment_confirmed",
        metadata: { stripeSessionId: "cs_test_1", profileId: "p1", method: ANALYTICS_METHOD },
      },
    ],
  });
  const visit = funnel.find((row) => row.key === "visit");
  const paid = funnel.find((row) => row.key === "paid");
  const apply = funnel.find((row) => row.key === "apply");
  assert.equal(visit?.events, 2);
  assert.equal(visit?.users, 1);
  assert.equal(apply?.users, 0);
  assert.equal(paid?.users, 1);
  assert.equal(conversionRate(paid?.users || 0, visit?.users || 0), 1);
});

test("sources and countries use the first visit of each person", () => {
  const logs = [
    view("2026-12-22T10:00:00.000Z", "a", { source: "google", country: "US" }),
    view("2026-12-22T10:10:00.000Z", "a", { source: "direct", country: "US" }),
    view("2026-12-22T11:00:00.000Z", "b", { source: "linkedin", country: "SK" }),
  ];
  const sources = countBySource(logs);
  const google = sources.find((row) => row.key === "google");
  const linkedin = sources.find((row) => row.key === "linkedin");
  assert.equal(google?.visitors, 1);
  assert.equal(google?.views, 1);
  assert.equal(linkedin?.visitors, 1);
  const countries = countByCountry(logs);
  assert.equal(countries.find((row) => row.key === "US")?.visitors, 1);
  assert.equal(countries.find((row) => row.key === "SK")?.visitors, 1);
});

test("legacy rows stay out of the current method", () => {
  const split = splitMethodLogs([
    view("2026-12-21T10:00:00.000Z", "old", { method: "" }),
    view("2026-12-22T10:00:00.000Z", "new"),
  ]);
  assert.equal(split.legacy.length, 1);
  assert.equal(split.current.length, 1);
});
