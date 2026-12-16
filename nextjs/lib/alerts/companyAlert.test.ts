import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { jobsForCompanyWatch, watchesForPlan, watchesForUser } from "./companyAlert";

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

test("a free account only hears about the first three saved companies", () => {
  const rows = [1, 2, 3, 4].map((n) => ({
    user_id: "u1",
    company_slug: `co-${n}`,
    created_at: `2026-12-0${n}T00:00:00.000Z`,
  }));
  const free = watchesForPlan(rows, "u1", Date.parse("2026-12-15T00:00:00.000Z"), false);
  assert.deepEqual(
    free.map((watch) => watch.slug),
    ["co-1", "co-2", "co-3"],
  );
  const paid = watchesForPlan(rows, "u1", Date.parse("2026-12-15T00:00:00.000Z"), true);
  assert.equal(paid.length, 4);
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
  assert.match(source, /watchesForPlan\(/);
  assert.equal(source.includes("watchesForUser("), false);
});
