import assert from "node:assert/strict";
import test from "node:test";
import { formatUsdFromCents, monthlyRecurringCents, ownerWeekWindow, shapeOwnerWeek, zonedDayStart } from "./ownerWeek";

test("the owner week starts at midnight in Europe/Bratislava", () => {
  const now = new Date("2026-12-12T11:00:00.000Z");
  const start = zonedDayStart(now, "Europe/Bratislava", -6);
  assert.equal(start.toISOString(), "2026-12-05T23:00:00.000Z");
  const window = ownerWeekWindow(now);
  assert.match(window.label, /6 Dec 2026/);
  assert.match(window.label, /12 Dec 2026/);
  assert.match(window.label, /Europe\/Bratislava/);
});

test("monthly revenue uses the Stripe interval and does not guess an unknown one", () => {
  assert.equal(monthlyRecurringCents({ unitAmount: 1499, interval: "month" }), 1499);
  assert.equal(monthlyRecurringCents({ unitAmount: 3499, interval: "month", intervalCount: 3 }), 1166);
  assert.equal(monthlyRecurringCents({ unitAmount: 8999, interval: "year" }), 750);
  assert.equal(monthlyRecurringCents({ unitAmount: 1199, interval: "month" }), 1199);
  assert.equal(monthlyRecurringCents({ unitAmount: 7499, interval: "year" }), 625);
  assert.equal(monthlyRecurringCents({ unitAmount: 1199, interval: "week" }), null);
  assert.equal(monthlyRecurringCents({ unitAmount: null, interval: "month" }), null);
  assert.equal(formatUsdFromCents(1199), "$11.99");
});

test("a missing owner-week figure stays missing", () => {
  const row = shapeOwnerWeek({
    windowLabel: "6 Dec 2026 – 12 Dec 2026, Europe/Bratislava",
    visits: null,
    visitViews: null,
    registrations: 2,
    confirmedAlerts: 8,
    newAlerts: 1,
    paying: 0,
    churn: null,
    mrrCents: null,
  });
  const byKey = Object.fromEntries(row.metrics.map((item) => [item.key, item]));
  assert.equal(byKey.visits.display, "Missing");
  assert.equal(byKey.visits.missing, true);
  assert.equal(byKey.registrations.display, "2");
  assert.equal(byKey.alerts.display, "8");
  assert.match(byKey.alerts.detail, /1 new this week/);
  assert.equal(byKey.paying.display, "0");
  assert.equal(byKey.churn.display, "Missing");
  assert.equal(byKey.mrr.display, "Missing");
  assert.match(row.note, /not zero/);
});
