import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { alertBellTarget, collectGatewayPayments, newAlertRoles, showHeaderPremium, showMobileHeaderPremium } from "./headerBell";

test("Premium sits next to Post a job only for guests and accounts that are not Premium", () => {
  assert.equal(showHeaderPremium({ loading: true, signedIn: false }), false);
  assert.equal(showHeaderPremium({ loading: false, signedIn: false }), true);
  assert.equal(showHeaderPremium({ loading: false, signedIn: true, role: "candidate" }), true);
  assert.equal(
    showHeaderPremium({ loading: false, signedIn: true, role: "candidate", premiumUntil: "2099-01-01T00:00:00.000Z" }),
    false,
  );
  assert.equal(showHeaderPremium({ loading: false, signedIn: true, role: "admin" }), false);
  assert.equal(
    showHeaderPremium({ loading: false, signedIn: true, subscriptionStatus: "active" }),
    false,
  );
  assert.equal(showMobileHeaderPremium({ loading: false, signedIn: false }), false);
  assert.equal(showMobileHeaderPremium({ loading: true, signedIn: true }), false);
  assert.equal(showMobileHeaderPremium({ loading: false, signedIn: true, role: "candidate" }), true);
  assert.equal(
    showMobileHeaderPremium({ loading: false, signedIn: true, role: "candidate", premiumUntil: "2099-01-01T00:00:00.000Z" }),
    false,
  );
});

test("gateway payments keep stored fields and name a missing payer address", () => {
  const rows = collectGatewayPayments([
    {
      id: "audit-1",
      at: "2026-12-01T10:00:00.000Z",
      action: "board_access_paid",
      name: "Ada",
      email: "ada@example.com",
      metadata: { stripeSessionId: "cs_1", amountTotal: 1199, currency: "usd" },
    },
    {
      id: "audit-2",
      at: "2026-12-02T10:00:00.000Z",
      action: "payment_confirmed",
      metadata: { stripeSessionId: "cs_1", profileId: "p1" },
    },
    {
      id: "audit-3",
      at: "2026-12-03T10:00:00.000Z",
      action: "payment_received",
      metadata: { amountTotal: 100, currency: "usd", paymentStatus: "paid" },
    },
    {
      id: "noise",
      at: "2026-12-04T10:00:00.000Z",
      action: "board_access_canceled",
      email: "gone@example.com",
    },
  ]);
  assert.equal(rows.length, 2);
  const premium = rows.find((row) => row.sessionId === "cs_1");
  assert.equal(premium?.who, "Ada");
  assert.equal(premium?.email, "ada@example.com");
  assert.equal(premium?.amount, "$11.99");
  assert.equal(premium?.address, null);
  assert.ok(premium?.absent.includes("payer address"));
  const listing = rows.find((row) => row.kind === "Job listing");
  assert.equal(listing?.amount, "$1.00");
  assert.ok(listing?.absent.includes("payer name"));
  assert.ok(listing?.absent.includes("payer email"));
  assert.ok(listing?.absent.includes("payer address"));
});

test("a signed-in alert bell opens matching jobs or companies and never payments", () => {
  const job = {
    id: "job-1",
    title: "Revenue Operations Manager",
    category: "revops",
    location: "Remote",
    salary: "$120,000 a year",
    companyName: "Northline",
    companySlug: "northline",
    timestamp: Date.parse("2026-12-10T00:00:00.000Z"),
    href: "/jobs/revenue-operations-manager--job-1",
  };
  const roles = newAlertRoles({
    alerts: [{ query: "revops", createdAt: "2026-12-01T00:00:00.000Z", lastRunAt: "2026-12-09T00:00:00.000Z" }],
    watches: [],
    jobs: [job],
    paid: false,
    now: Date.parse("2026-12-16T00:00:00.000Z"),
  });
  assert.equal(roles.length, 1);
  assert.equal(roles[0]?.source, "search");
  const bell = alertBellTarget({ alertOn: true, roles, seenIds: [] });
  assert.equal(bell.show, true);
  assert.equal(bell.href, "/jobs?alert=new");
  assert.equal(bell.count, 1);
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: ["job-1"] }).show, false);
  assert.equal(alertBellTarget({ alertOn: false, roles, seenIds: [] }).show, false);

  const companyOnly = newAlertRoles({
    alerts: [],
    watches: [{ slug: "northline", sinceMs: Date.parse("2026-12-01T00:00:00.000Z") }],
    jobs: [job],
    paid: true,
    now: Date.parse("2026-12-16T00:00:00.000Z"),
  });
  assert.equal(alertBellTarget({ alertOn: true, roles: companyOnly, seenIds: [] }).href, "/companies?alert=new");

  const inbox = readFileSync(new URL("../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  const payments = readFileSync(new URL("../app/api/admin/payments/route.ts", import.meta.url), "utf8");
  assert.equal(inbox.includes("payer address"), false);
  assert.equal(inbox.includes("collectGatewayPayments"), false);
  assert.match(payments, /role !== "admin"/);
  const nav = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  const desk = readFileSync(new URL("../components/AdminDashboard.tsx", import.meta.url), "utf8");
  assert.match(nav, /Post a job[\s\S]{0,500}href="\/upgrade"/);
  assert.match(nav, /<HeaderBell \/>/);
  assert.match(desk, /id: "pricing", label: "Pricing"/);
});
