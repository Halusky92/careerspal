import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  COMPANY_FOLLOW_MAIL_UNAVAILABLE,
  companyFollowMailStatus,
  jobsForCompanyWatch,
  limitCompanyWatches,
  watchesForUser,
} from "./companyAlert";

test("a saved company matches a newer role from that company", () => {
  const watches = watchesForUser(
    [{ user_id: "u1", company_slug: "Acme", created_at: "2026-12-01T00:00:00.000Z" }],
    "u1",
    Date.parse("2026-12-15T00:00:00.000Z"),
  );
  const jobs = jobsForCompanyWatch(
    [
      { id: "new", name: "Acme", slug: "acme", atMs: Date.parse("2026-12-10T00:00:00.000Z") },
      { id: "old", name: "Acme", slug: "acme", atMs: Date.parse("2026-11-01T00:00:00.000Z") },
      { id: "other", name: "Other", slug: "other", atMs: Date.parse("2026-12-10T00:00:00.000Z") },
    ],
    watches,
  );
  assert.deepEqual(jobs.map((job) => job.id), ["new"]);
});

test("premium company mail keeps every follow and a free account stays at 3", () => {
  const watches = [1, 2, 3, 4].map((n) => ({ slug: `c${n}`, sinceMs: 0, savedAtMs: n }));
  assert.deepEqual(
    limitCompanyWatches(watches, true).map((watch) => watch.slug),
    ["c1", "c2", "c3", "c4"],
  );
  assert.deepEqual(
    limitCompanyWatches(watches, false).map((watch) => watch.slug),
    ["c1", "c2", "c3"],
  );
});

test("a missing saved_companies table does not count as company mail sending", () => {
  const missing = companyFollowMailStatus({ code: "PGRST205", message: "Could not find the table public.saved_companies in the schema cache" });
  assert.equal(missing.sending, false);
  assert.equal(missing.reason, COMPANY_FOLLOW_MAIL_UNAVAILABLE);
  assert.match(missing.reason || "", /cp_saved_companies_local/);
  assert.match(missing.reason || "", /20261215230000_saved_companies\.sql/);
  assert.equal(companyFollowMailStatus(null).sending, true);
});

test("company mail stays behind the Premium instant and Tuesday gates", () => {
  const source = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  const daily = [...source.matchAll(/if \(cadence === "daily" && !paid && !trial\) continue/g)];
  const weekly = [...source.matchAll(/if \(cadence === "weekly" && paid && !trial\) continue/g)];
  assert.equal(daily.length, 2);
  assert.equal(weekly.length, 2);
  const firstWatch = source.indexOf("jobsForCompanyWatch(");
  assert.ok(firstWatch > source.indexOf('if (cadence === "daily" && !paid && !trial) continue'));
  assert.equal(source.includes("Resend"), true);
  assert.match(source, /companyFollowMailStatus/);
  assert.match(source, /limitCompanyWatches/);
  assert.match(source, /companies: companyCards/);
});
