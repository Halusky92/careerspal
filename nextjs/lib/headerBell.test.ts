import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadBellSeen, saveBellSeen, type BellSeenStore } from "./bellSeen";
import {
  alertBellTarget,
  collectGatewayPayments,
  mergeAlertSeen,
  mergeBellSeen,
  newAlertRoles,
  paymentBellListing,
  PAYMENTS_BELL_CLEAR,
  seenIdsAfterBellOpen,
  showHeaderPremium,
  showMobileHeaderPremium,
  trimSeenIds,
  visibleAlertJobs,
} from "./headerBell";

test("header Premium shows only for guests and accounts that are not Premium", () => {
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
  const germany = {
    ...job,
    id: "job-de",
    location: "Remote - Germany",
    timestamp: Date.parse("2026-12-15T00:00:00.000Z"),
    href: "/jobs/revenue-operations-manager--job-de",
  };
  const unitedStates = {
    ...job,
    id: "job-us",
    location: "Remote • United States",
    timestamp: Date.parse("2026-12-11T00:00:00.000Z"),
    href: "/jobs/revenue-operations-manager--job-us",
  };
  const openOrder = newAlertRoles({
    alerts: [{ query: "revops", createdAt: "2026-12-01T00:00:00.000Z", lastRunAt: "2026-12-09T00:00:00.000Z" }],
    watches: [],
    jobs: [germany, unitedStates],
    paid: true,
    now: Date.parse("2026-12-16T00:00:00.000Z"),
  });
  assert.deepEqual(
    openOrder.map((role) => role.id),
    ["job-us", "job-de"],
  );
  const germanyOnly = newAlertRoles({
    alerts: [{
      query: JSON.stringify({ categories: "revops", locations: ["Germany"] }),
      createdAt: "2026-12-01T00:00:00.000Z",
      lastRunAt: "2026-12-09T00:00:00.000Z",
    }],
    watches: [],
    jobs: [germany, unitedStates],
    paid: true,
    now: Date.parse("2026-12-16T00:00:00.000Z"),
  });
  assert.deepEqual(
    germanyOnly.map((role) => role.id),
    ["job-de"],
  );
  const bell = alertBellTarget({ alertOn: true, roles, seenIds: [] });
  assert.equal(bell.show, true);
  assert.equal(bell.href, "/jobs");
  assert.equal(bell.count, 1);
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: ["job-1"] }).show, true);
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: ["job-1"] }).count, 0);
  assert.equal(alertBellTarget({ alertOn: false, roles, seenIds: [] }).show, false);

  const companyOnly = newAlertRoles({
    alerts: [],
    watches: [{ slug: "northline", sinceMs: Date.parse("2026-12-01T00:00:00.000Z") }],
    jobs: [job],
    paid: true,
    now: Date.parse("2026-12-16T00:00:00.000Z"),
  });
  assert.equal(alertBellTarget({ alertOn: true, roles: companyOnly, seenIds: [] }).href, "/jobs");

  const inbox = readFileSync(new URL("../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  const payments = readFileSync(new URL("../app/api/admin/payments/route.ts", import.meta.url), "utf8");
  assert.equal(inbox.includes("payer address"), false);
  assert.equal(inbox.includes("collectGatewayPayments"), false);
  assert.match(payments, /role !== "admin"/);
  const nav = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
  const desk = readFileSync(new URL("../components/AdminDashboard.tsx", import.meta.url), "utf8");
  assert.match(nav, /cp-header-premium/);
  assert.match(nav, /href="\/upgrade"/);
  assert.equal(/hidden items-center justify-end[\s\S]{0,400}Post a job/.test(nav), false);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.cp-header-premium/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.cp-header-premium/);
  assert.match(nav, /<HeaderBell \/>/);
  assert.match(desk, /id: "pricing", label: "Pricing"/);
  assert.match(payments, /seenIds/);
  assert.match(payments, /saveBellSeen/);
  const bellSource = readFileSync(new URL("../components/HeaderBell.tsx", import.meta.url), "utf8");
  assert.match(bellSource, /seenIdsAfterBellOpen/);
  assert.match(bellSource, /Open Pricing/);
  assert.match(bellSource, /AlertJobsBell/);
  assert.match(bellSource, /onMarkRead=\{markRoleRead\}/);
  assert.match(bellSource, /onMarkSeen=\{markRolesSeen\}/);
  assert.match(bellSource, /onClear=\{clearRoles\}/);
  assert.equal(bellSource.includes("cp_bell_preview"), false);
  const menu = readFileSync(new URL("../components/AlertJobsBell.tsx", import.meta.url), "utf8");
  assert.match(menu, /Notifications/);
  assert.match(menu, /role="dialog"/);
  assert.match(menu, /openBoardJob/);
  assert.match(menu, /onClearRef\.current\?\.\(\)/);
  assert.match(menu, /closeAndMarkSeen/);
  assert.equal(menu.includes("See new jobs"), false);
  assert.equal(menu.includes("NewJobsTable"), false);
  assert.equal(menu.includes("Apply"), false);
  assert.equal(menu.includes("CompactBoardFilters"), false);
  const redirect = readFileSync(new URL("../components/AlertNewRoles.tsx", import.meta.url), "utf8");
  assert.match(redirect, /next.delete\("alert"\)/);
  assert.equal(redirect.includes("NewJobsTable"), false);
  const filters = readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.match(filters, /locationSelectionLabel\(pickedPlaces\)/);
  assert.match(filters, /togglePlace\(value\.location, label\)/);
});

function memoryBell(missing = false) {
  let profile: string[] = [];
  let audit: string[] = [];
  const store: BellSeenStore = {
    async readProfile() {
      return { missing, ids: missing ? [] : profile, error: null };
    },
    async writeProfile(ids) {
      if (missing) return { missing: true, error: null };
      profile = ids;
      return { missing: false, error: null };
    },
    async readAudit() {
      return { ids: audit, error: null };
    },
    async writeAudit(ids) {
      audit = ids;
      return null;
    },
  };
  return { store, profile: () => profile, audit: () => audit };
}

test("opening the bell clears the empty payments notice on the next open and the next login", async () => {
  const { store, profile } = memoryBell();
  assert.equal(paymentBellListing([], []).emptyNotice, true);
  const opened = seenIdsAfterBellOpen([], []);
  assert.ok(opened.includes(PAYMENTS_BELL_CLEAR));
  const saved = await saveBellSeen(store, opened);
  assert.equal(saved.error, null);
  assert.equal(paymentBellListing([], saved.seenIds).emptyNotice, false);
  const login = await loadBellSeen(store);
  assert.deepEqual(login, profile());
  assert.equal(paymentBellListing([], login).emptyNotice, false);
  assert.equal(paymentBellListing([], login).items.length, 0);
});

test("opening the bell marks every current payment seen without opening each row", async () => {
  const { store } = memoryBell();
  const payments = [
    { id: "row-a", sessionId: "cs_a", who: "Ada" },
    { id: "row-b", sessionId: "cs_b", who: "Bea" },
  ];
  const first = paymentBellListing(payments, []);
  assert.equal(first.items.length, 2);
  assert.equal(first.emptyNotice, false);
  const saved = await saveBellSeen(store, seenIdsAfterBellOpen(payments, []));
  const again = paymentBellListing(payments, saved.seenIds);
  assert.equal(again.items.length, 0);
  assert.equal(again.emptyNotice, false);
  const replaced = paymentBellListing([{ id: "row-a-new", sessionId: "cs_a", who: "Ada" }], await loadBellSeen(store));
  assert.equal(replaced.items.length, 0);
  const later = paymentBellListing(
    [...payments, { id: "row-c", sessionId: "cs_c", who: "Cleo" }],
    await loadBellSeen(store),
  );
  assert.equal(later.items.length, 1);
  assert.equal(later.items[0]?.who, "Cleo");
  const other = memoryBell();
  assert.equal((await loadBellSeen(other.store)).length, 0);
  assert.equal(paymentBellListing(payments, []).items.length, 2);
});

test("a missing profile column still keeps seen bell ids for the next login", async () => {
  const { store, audit } = memoryBell(true);
  const saved = await saveBellSeen(store, seenIdsAfterBellOpen([{ id: "pay-1", sessionId: "" }], []));
  assert.equal(saved.error, null);
  assert.ok(audit().includes("pay-1"));
  assert.equal(audit().includes(PAYMENTS_BELL_CLEAR), true);
  const login = await loadBellSeen(store);
  assert.equal(paymentBellListing([{ id: "pay-1", sessionId: "" }], login).items.length, 0);
  assert.equal(paymentBellListing([{ id: "pay-1", sessionId: "" }], login).emptyNotice, false);
});

test("opening the alert bell then dismissing or clicking beside marks the current roles seen", () => {
  const roles = [
    { id: "job-1", source: "search" as const },
    { id: "job-2", source: "search" as const },
    { id: "job-3", source: "company" as const },
  ];
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: [] }).count, 3);
  const afterOne = mergeAlertSeen([], ["job-1"]);
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: afterOne }).count, 2);
  const afterPanel = mergeAlertSeen(afterOne, roles.map((role) => role.id));
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: afterPanel }).count, 0);
  assert.equal(alertBellTarget({ alertOn: true, roles, seenIds: afterPanel }).show, true);
  const later = alertBellTarget({
    alertOn: true,
    roles: [...roles, { id: "job-4", source: "search" as const }],
    seenIds: afterPanel,
  });
  assert.equal(later.count, 1);
});

test("the panel X clears the notifications currently listed", () => {
  const jobs = [{ id: "job-1" }, { id: "job-2" }, { id: "job-3" }];
  const cleared = mergeAlertSeen([], jobs.map((job) => job.id));
  assert.deepEqual(visibleAlertJobs(jobs, cleared), []);
  assert.deepEqual(
    visibleAlertJobs([...jobs, { id: "job-4" }], cleared).map((job) => job.id),
    ["job-4"],
  );
  const bell = alertBellTarget({
    alertOn: true,
    roles: visibleAlertJobs(
      [...jobs, { id: "job-4" }].map((job) => ({ ...job, source: "search" as const })),
      cleared,
    ),
    seenIds: cleared,
  });
  assert.equal(bell.count, 1);
  assert.equal(bell.show, true);
});

test("the clear marker stays when old payment ids are trimmed", () => {
  const ids = [PAYMENTS_BELL_CLEAR, ...Array.from({ length: 250 }, (_, index) => `cs_${index}`)];
  const trimmed = trimSeenIds(ids);
  assert.equal(trimmed.length, 200);
  assert.equal(trimmed.includes(PAYMENTS_BELL_CLEAR), true);
  assert.equal(trimmed.includes("cs_249"), true);
  assert.equal(trimmed.includes("cs_0"), false);
  assert.deepEqual(mergeBellSeen(trimmed, ["cs_new"]), [...trimmed.filter((id) => id !== PAYMENTS_BELL_CLEAR).slice(1), "cs_new", PAYMENTS_BELL_CLEAR]);
});
