import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  SALARY_BOARD_SELECT,
  parseSalarySnapshot,
  salaryBoardJobFromRow,
  salaryBoardJobsFromPublishedRows,
  salarySnapshotFresh,
  type SalaryBoardSourceRow,
} from "./salaryBoardCache";
import { salaryIndexFromJobs, salaryRoleFromJobs } from "./salaryBoardSummary";

const posting = (salaryLine: string) =>
  `${"Operations work across planning, reporting, and internal process. ".repeat(80)}${salaryLine}`;

function sourceRow(overrides: Partial<SalaryBoardSourceRow> & { id: string; title: string }): SalaryBoardSourceRow {
  return {
    salary: "",
    salary_min: null,
    salary_max: null,
    salary_currency: "USD",
    category: "Operations",
    timestamp: Date.parse("2026-12-20T12:00:00.000Z"),
    published_at: "2026-12-20T12:00:00.000Z",
    created_at: "2026-12-20T12:00:00.000Z",
    updated_at: "2026-12-21T12:00:00.000Z",
    location: "Remote • United States",
    remote_policy: "Remote",
    origin: "greenhouse",
    companies: { name: "Northwind" },
    ...overrides,
  };
}

test("salary rebuild select does not load posting bodies", () => {
  assert.equal(SALARY_BOARD_SELECT.includes("description"), false);
  const cache = fs.readFileSync(new URL("./salaryBoardCache.ts", import.meta.url), "utf8");
  assert.equal(cache.includes("id,title,description,salary"), false);
  assert.match(cache, /select\("id,description"\)/);
  assert.match(cache, /salary_payload/);
  assert.match(cache, /salary-board-v6/);
  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /rememberSalaryBoardJobsFromBoardRows/);
  assert.match(catalog, /writeSharedSalarySnapshot/);
  const migration = fs.readFileSync(
    new URL("../supabase/migrations/20261230130000_board_index_salary_payload.sql", import.meta.url),
    "utf8",
  );
  assert.match(migration, /salary_payload jsonb/);
  assert.match(migration, /salary_built_at timestamptz/);
  assert.equal(migration.includes("drop "), false);
});

test("parsed salary rows keep the same USD figures after the description is dropped", () => {
  const rows = ["Northwind", "Contoso", "Fabrikam"].map((company, index) =>
    sourceRow({
      id: `pay-${index}`,
      title: "Revenue Operations Manager",
      companies: { name: company },
      description: posting("The annual base salary for this role is $140,000 - $160,000 USD."),
    }),
  );
  const jobs = rows.map((row) => salaryBoardJobFromRow(row, row.description || ""));
  assert.equal(jobs.every((job) => job && job.description === ""), true);
  assert.equal(jobs[0]?.salaryMin, 140000);
  assert.equal(jobs[0]?.salaryMax, 160000);
  const snapshot = parseSalarySnapshot(jobs);
  assert.ok(snapshot);
  const fromPosting = salaryIndexFromJobs(jobs.filter((job) => job != null));
  const fromSnapshot = salaryIndexFromJobs(snapshot);
  assert.equal(fromSnapshot.postings, fromPosting.postings);
  assert.equal(fromSnapshot.median, fromPosting.median);
  assert.equal(fromSnapshot.median, 150000);
  const role = salaryRoleFromJobs(snapshot, "revenue-operations-manager");
  assert.ok(role);
  assert.equal(role.count, 3);
  assert.equal(role.median, 150000);
});

test("stored USD columns stay in the snapshot when the posting is not needed", () => {
  const job = salaryBoardJobFromRow(
    sourceRow({
      id: "cols-1",
      title: "Business Operations Manager",
      salary: "$120k–$140k a year",
      salary_min: 120000,
      salary_max: 140000,
    }),
    "",
  );
  assert.ok(job);
  assert.equal(job.salaryMin, 120000);
  assert.equal(job.salaryMax, 140000);
  assert.equal(job.description, "");
});

test("niche, category, and US-market rules still use the posting once at rebuild", () => {
  const gtm = salaryBoardJobFromRow(
    sourceRow({
      id: "gtm-1",
      title: "GTM Engineer",
      category: "Other",
      salary: "$140k–$160k a year",
      salary_min: 140000,
      salary_max: 160000,
    }),
    "Build go-to-market systems and internal process automation for revenue operations.",
  );
  assert.ok(gtm);
  assert.equal(gtm.unitedStatesMarket, true);
  const rejected = salaryBoardJobFromRow(
    sourceRow({
      id: "gtm-2",
      title: "GTM Engineer",
      category: "Other",
      salary: "$140k–$160k a year",
    }),
    "Build the product API and the frontend.",
  );
  assert.equal(rejected, null);

  const remoteUs = salaryBoardJobFromRow(
    sourceRow({
      id: "us-1",
      title: "Operations Manager",
      location: "Remote",
      remote_policy: "Remote",
      salary: "$110k–$130k a year",
      salary_min: 110000,
      salary_max: 130000,
    }),
    "This role is remote in the United States.",
  );
  assert.ok(remoteUs);
  assert.equal(remoteUs.unitedStatesMarket, true);
  const snapshot = parseSalarySnapshot([remoteUs]);
  assert.equal(snapshot?.[0]?.unitedStatesMarket, true);
  assert.equal(snapshot?.[0]?.description, "");
});

test("a shared salary snapshot stays fresh for the board generation window", () => {
  const now = Date.parse("2026-12-30T10:00:00.000Z");
  assert.equal(
    salarySnapshotFresh({
      builtAt: now - 60_000,
      sourceUpdatedAt: "2026-12-30T09:59:00.000Z",
      latestSourceUpdatedAt: "2026-12-30T09:59:00.000Z",
      now,
    }),
    true,
  );
  assert.equal(
    salarySnapshotFresh({
      builtAt: now - 301_000,
      sourceUpdatedAt: "2026-12-30T09:59:00.000Z",
      latestSourceUpdatedAt: "2026-12-30T09:59:00.000Z",
      now,
    }),
    false,
  );
  assert.equal(
    salarySnapshotFresh({
      builtAt: now - 60_000,
      sourceUpdatedAt: "2026-12-30T09:50:00.000Z",
      latestSourceUpdatedAt: "2026-12-30T09:59:00.000Z",
      now,
    }),
    false,
  );
});

test("salary snapshot payload drops descriptions and stays smaller than posting bodies", () => {
  const description = posting("Pay is $130,000 - $150,000 USD.");
  const rows = Array.from({ length: 40 }, (_, index) =>
    sourceRow({
      id: `size-${index}`,
      title: "Operations Manager",
      companies: { name: `Company ${index}` },
      description,
    }),
  );
  const before = JSON.stringify(rows.map((row) => ({ ...row, description }))).length;
  const jobs = salaryBoardJobsFromPublishedRows(
    rows,
    new Map(rows.map((row) => [row.id, row.description || ""])),
  );
  const after = JSON.stringify(jobs).length;
  assert.equal(jobs.every((job) => job.description === ""), true);
  assert.equal(after < before / 4, true);
});
