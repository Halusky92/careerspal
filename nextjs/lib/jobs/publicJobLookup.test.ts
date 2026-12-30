import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  APPLY_CLOSED_NOTICE,
  APPLY_LOOKUP_UNAVAILABLE_NOTICE,
  JOB_LOOKUP_UNAVAILABLE_ERROR,
  JOB_LOOKUP_UNAVAILABLE_STATUS,
  JOB_NOT_FOUND_ERROR,
  applyJobLookupFailure,
  classifyJobRowLookup,
  interpretApiFallback,
  interpretDirectLookup,
  publicJobLookupFailure,
} from "./publicJobLookup";

const hiddenStatuses = ["paused", "draft", "rejected", "pending_review", "private", "closed", "archived"] as const;

const timeoutError = { code: "FETCH_FAILED", message: "FetchError: request timeout" };
const statementTimeout = { code: "57014", message: "canceling statement due to statement timeout" };
const upstream5xx = { code: "PGRST000", message: "Could not connect to the database. HTTP 503" };
const schemaCacheError = {
  code: "PGRST205",
  message: "Could not find the table 'public.jobs' in the schema cache",
};
const missingRowError = { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" };

function assertUnavailableLookup(error: { code?: string; message?: string }) {
  assert.equal(classifyJobRowLookup({ data: null, error }), "unavailable");
  assert.deepEqual(publicJobLookupFailure("unavailable"), {
    status: JOB_LOOKUP_UNAVAILABLE_STATUS,
    error: JOB_LOOKUP_UNAVAILABLE_ERROR,
  });
  assert.deepEqual(applyJobLookupFailure({ lookup: "unavailable" }), {
    status: JOB_LOOKUP_UNAVAILABLE_STATUS,
    notice: APPLY_LOOKUP_UNAVAILABLE_NOTICE,
  });
  assert.notEqual(applyJobLookupFailure({ lookup: "unavailable" })?.notice, APPLY_CLOSED_NOTICE);

  const direct = interpretDirectLookup({
    jobId: "job_1",
    configured: true,
    row: null,
    error,
    isPublic: false,
  });
  assert.deepEqual(direct, { outcome: "retry", reason: "query_failed" });
  if (direct.outcome !== "retry") return;
  assert.deepEqual(
    interpretApiFallback({
      reason: direct.reason,
      status: 404,
      job: null,
      isPublic: false,
    }),
    { outcome: "unavailable" },
  );
  assert.deepEqual(
    interpretApiFallback({
      reason: direct.reason,
      status: 503,
      job: null,
      isPublic: false,
    }),
    { outcome: "unavailable" },
  );
}

for (const status of hiddenStatuses) {
  test(`${status} job is a real miss, not a database outage`, () => {
    const result = interpretDirectLookup({
      jobId: "job_1",
      configured: true,
      row: { id: "job_1", status },
      error: null,
      isPublic: false,
    });
    assert.deepEqual(result, { outcome: "missing" });
  });
}

test("published on-niche job is public even when the listing is no longer live", () => {
  const row = { id: "job_live", status: "published", timestamp: 1 };
  const result = interpretDirectLookup({
    jobId: row.id,
    configured: true,
    row,
    error: null,
    isPublic: true,
  });
  assert.deepEqual(result, { outcome: "found", job: row });
});

test("unknown id and deleted row are misses", () => {
  assert.deepEqual(
    interpretDirectLookup({
      jobId: "missing",
      configured: true,
      row: null,
      error: { code: "PGRST116" },
      isPublic: false,
    }),
    { outcome: "missing" },
  );
  assert.deepEqual(
    interpretDirectLookup({
      jobId: "not-a-uuid",
      configured: true,
      row: null,
      error: { code: "22P02" },
      isPublic: false,
    }),
    { outcome: "missing" },
  );
  assert.deepEqual(
    interpretDirectLookup({
      jobId: null,
      configured: true,
      row: null,
      error: null,
      isPublic: false,
    }),
    { outcome: "missing" },
  );
});

function assertSidePathFailure(error: { code?: string; message?: string }) {
  const lookup = classifyJobRowLookup({ data: null, error });
  assert.equal(lookup, "unavailable");
  assert.deepEqual(publicJobLookupFailure(lookup), {
    status: JOB_LOOKUP_UNAVAILABLE_STATUS,
    error: JOB_LOOKUP_UNAVAILABLE_ERROR,
  });
  assert.notEqual(publicJobLookupFailure(lookup).status, 404);
  assert.notEqual(publicJobLookupFailure(lookup).error, JOB_NOT_FOUND_ERROR);
}

test("a timeout is not a closed or missing job", () => {
  assertUnavailableLookup(timeoutError);
  assertUnavailableLookup(statementTimeout);
  assertUnavailableLookup({ code: "", message: "TypeError: fetch failed" });
  assertSidePathFailure(timeoutError);
  assertSidePathFailure(statementTimeout);
});

test("a 5xx or upstream database failure is not a closed or missing job", () => {
  assertUnavailableLookup(upstream5xx);
  assertUnavailableLookup({ code: "08006", message: "connection failure" });
  assertSidePathFailure(upstream5xx);
  assertSidePathFailure({ code: "08006", message: "connection failure" });
});

test("a schema-cache failure is not a closed or missing job", () => {
  assertUnavailableLookup(schemaCacheError);
  assertUnavailableLookup({
    code: "PGRST204",
    message: "Could not find the 'status' column of 'jobs' in the schema cache",
  });
  assertSidePathFailure(schemaCacheError);
});

test("a real missing job stays a miss and Apply can still say closed", () => {
  assert.equal(classifyJobRowLookup({ data: null, error: missingRowError }), "missing");
  assert.equal(classifyJobRowLookup({ data: null, error: null }), "missing");
  assert.deepEqual(publicJobLookupFailure("missing"), { status: 404, error: JOB_NOT_FOUND_ERROR });
  assert.deepEqual(applyJobLookupFailure({ lookup: "missing" }), {
    status: 404,
    notice: APPLY_CLOSED_NOTICE,
  });
});

test("a real closed job stays closed on Apply and hidden from the public job API", () => {
  const row = { id: "job_closed", status: "closed" };
  assert.equal(classifyJobRowLookup({ data: row, error: null }), "found");
  assert.deepEqual(
    interpretDirectLookup({
      jobId: row.id,
      configured: true,
      row,
      error: null,
      isPublic: false,
    }),
    { outcome: "missing" },
  );
  assert.deepEqual(applyJobLookupFailure({ lookup: "found", status: "closed" }), {
    status: 410,
    notice: APPLY_CLOSED_NOTICE,
  });
  assert.equal(applyJobLookupFailure({ lookup: "found", status: "published" }), null);
});

test("a failed database read is not turned into a miss when the API also returns 404", () => {
  const direct = interpretDirectLookup({
    jobId: "job_1",
    configured: true,
    row: null,
    error: { code: "08006" },
    isPublic: false,
  });
  assert.equal(direct.outcome, "retry");
  if (direct.outcome !== "retry") return;
  assert.deepEqual(
    interpretApiFallback({
      reason: direct.reason,
      status: 404,
      job: null,
      isPublic: false,
    }),
    { outcome: "unavailable" },
  );
});

test("API fallback can still recover a public job after a query failure", () => {
  const job = { id: "job_1", status: "published" };
  assert.deepEqual(
    interpretApiFallback({
      reason: "query_failed",
      status: 200,
      job,
      isPublic: true,
    }),
    { outcome: "found", job },
  );
});

test("without a database client, only an explicit API 404 is a miss", () => {
  assert.deepEqual(
    interpretApiFallback({
      reason: "not_configured",
      status: 404,
      job: null,
      isPublic: false,
    }),
    { outcome: "missing" },
  );
  assert.deepEqual(
    interpretApiFallback({
      reason: "not_configured",
      status: 500,
      job: null,
      isPublic: false,
    }),
    { outcome: "unavailable" },
  );
  assert.deepEqual(
    interpretApiFallback({
      reason: "not_configured",
      status: null,
      job: null,
      isPublic: false,
    }),
    { outcome: "unavailable" },
  );
});

test("job page and job API keep lookup failures off the closed path", () => {
  const app = path.join(process.cwd(), "app");
  assert.equal(fs.existsSync(path.join(app, "loading.tsx")), false);
  assert.equal(fs.existsSync(path.join(app, "jobs", "loading.tsx")), false);
  assert.equal(fs.existsSync(path.join(app, "jobs", "[slug]", "loading.tsx")), false);
  assert.equal(fs.existsSync(path.join(app, "jobs", "(board)", "loading.tsx")), true);
  assert.equal(fs.existsSync(path.join(app, "(home)", "loading.tsx")), false);

  const page = fs.readFileSync(path.join(app, "jobs", "[slug]", "page.tsx"), "utf8");
  const missing = page.indexOf("notFound();");
  const suspense = page.indexOf("<Suspense");
  assert.ok(missing > 0 && suspense > missing);
  assert.match(page, /fallback=\{null\}/);
  assert.match(page, /export const revalidate = 300/);
  assert.match(page, /export function generateStaticParams/);
  assert.match(page, /dynamicParams = true/);
  assert.equal(page.includes("force-dynamic"), false);
  assert.equal(page.includes("viewerTier"), false);
  assert.equal(page.includes("cookies("), false);
  assert.match(page, /omitPublicApplyUrl/);
  assert.match(page, /publicJobPostingLd/);
  assert.match(page, /JobLookupUnavailableError/);
  assert.match(page, /interpretDirectLookup/);
  assert.match(page, /interpretApiFallback/);
  assert.match(page, /lookupErrorFromUnknown/);
  assert.match(page, /outcome === "unavailable"/);
  assert.match(page, /if \(loaded\.outcome !== "found"\) notFound\(\)/);

  const jobApi = fs.readFileSync(path.join(app, "api", "jobs", "[id]", "route.ts"), "utf8");
  const getHandler = jobApi.slice(0, jobApi.indexOf("export const PATCH"));
  assert.match(getHandler, /classifyJobRowLookup/);
  assert.match(getHandler, /publicJobLookupFailure/);
  assert.match(getHandler, /result\.error/);
  assert.equal(getHandler.includes("if (!data)"), false);

  const applyApi = fs.readFileSync(path.join(app, "api", "jobs", "[id]", "apply", "route.ts"), "utf8");
  assert.match(applyApi, /classifyJobRowLookup/);
  assert.match(applyApi, /applyJobLookupFailure/);
  assert.match(applyApi, /result\.error/);
  assert.match(applyApi, /APPLY_LOOKUP_UNAVAILABLE_NOTICE/);

  for (const side of ["view", "match", "report"] as const) {
    const source = fs.readFileSync(path.join(app, "api", "jobs", "[id]", side, "route.ts"), "utf8");
    assert.match(source, /classifyJobRowLookup/, side);
    assert.match(source, /publicJobLookupFailure/, side);
    assert.match(source, /result\.error/, side);
    assert.equal(source.includes("if (!job)"), false, side);
    assert.equal(source.includes('{ error: "Job not found" }'), false, side);
  }

  const applyClient = fs.readFileSync(path.join(process.cwd(), "lib", "candidateApply.ts"), "utf8");
  assert.match(applyClient, /status >= 500/);
  assert.match(applyClient, /Apply is not available right now/);

  const middleware = fs.readFileSync(path.join(process.cwd(), "middleware.ts"), "utf8");
  assert.equal(middleware.includes("fetchPublishedJobBySlug"), false);
  assert.equal(middleware.includes("loadPublicJob"), false);
});
