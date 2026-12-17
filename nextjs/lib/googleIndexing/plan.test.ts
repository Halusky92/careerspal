import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  canonicalJobUrl,
  isIndexableJobPageUrl,
  GOOGLE_INDEXING_DEFAULT_DAILY_QUOTA,
  GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING,
  googleIndexingLiveEnabled,
  indexFingerprint,
  indexVisibility,
  planIndexNotifications,
  parseApproval,
  resolveIndexingDailyQuota,
  type IndexJobSnapshot,
  type SentNotice,
} from "./plan";

function job(overrides: Partial<IndexJobSnapshot> = {}): IndexJobSnapshot {
  return {
    id: "job-1",
    title: "Revenue Operations Manager",
    company: "Example",
    location: "United States",
    workMode: "Remote",
    employmentType: "Full-time",
    salaryLabel: "$120k–$150k a year",
    salaryMin: 120000,
    salaryMax: 150000,
    salaryCurrency: "USD",
    salaryPeriod: "year",
    applyUrl: "https://jobs.example.com/revops",
    description: "Own the weekly forecast.",
    contentHash: "hash-a",
    visibility: "job_posting",
    ...overrides,
  };
}

function sent(overrides: Partial<SentNotice> = {}): SentNotice {
  const current = job();
  return {
    url: canonicalJobUrl(current),
    jobId: current.id,
    type: "URL_UPDATED",
    fingerprint: indexFingerprint(current),
    sentAt: "2026-11-13T00:00:00.000Z",
    ...overrides,
  };
}

test("visibility follows the public job page", () => {
  assert.equal(indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: true }), "job_posting");
  assert.equal(indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: true, early: true }), "job_posting");
  assert.equal(indexVisibility({ status: "published", onNiche: true, live: false, jobPosting: false }), "noindex");
  assert.equal(indexVisibility({ status: "pending_review", onNiche: true, live: true, jobPosting: false }), "gone");
  assert.equal(indexVisibility({ status: "published", onNiche: false, live: true, jobPosting: true }), "gone");
  assert.equal(
    indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: false }),
    "public_without_posting",
  );
  assert.equal(
    indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: false, pastSource: true }),
    "past_source",
  );
  assert.equal(
    indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: true, pastSource: true }),
    "job_posting",
  );
  assert.equal(
    indexVisibility({ status: "published", onNiche: true, live: true, jobPosting: true, early: true, pastSource: true }),
    "job_posting",
  );
});

test("live sending stays off until it is explicitly enabled", () => {
  assert.equal(googleIndexingLiveEnabled(), false);
  const route = readFileSync(new URL("../../app/api/cron/google-indexing/route.ts", import.meta.url), "utf8");
  assert.equal(route.includes(".insert("), false);
  assert.equal(route.includes(".update("), false);
  assert.equal(route.includes(".delete("), false);
  assert.equal(route.includes("indexing.googleapis"), false);
  assert.equal(route.includes("searchParams.get(\"secret\")"), false);
  assert.match(route, /searchParams.get\("live"\) === "1"/);
  assert.match(route, /export async function POST/);
  assert.match(route, /approval_required/);
  assert.match(route, /cronRequestAuthorized/);
  const workflow = readFileSync(new URL("../../../.github/workflows/careerspal-greenhouse-daily.yml", import.meta.url), "utf8");
  const indexing = workflow.slice(workflow.indexOf("run_indexing_dry_run()"), workflow.indexOf("failed=0"));
  assert.equal((workflow.match(/run_liveness \|\|/g) || []).length, 1);
  assert.match(indexing, /Authorization: Bearer \$CRON_SECRET/);
  assert.equal(indexing.includes("secret="), false);
  assert.equal(indexing.includes("live=1"), false);
  assert.match(workflow, /api\/cron\/stale-jobs/);
});

test("canonical job URLs use www", () => {
  assert.equal(
    canonicalJobUrl(job()),
    "https://www.careerspal.com/jobs/revenue-operations-manager--job-1",
  );
});

test("first run backfills current job postings and does not invent deletions", () => {
  const plan = planIndexNotifications({
    jobs: [job(), job({ id: "job-2", title: "Product Operations Manager" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
  });
  assert.equal(plan.aborted, null);
  assert.equal(plan.liveSending, false);
  assert.equal(plan.totalUpdated, 2);
  assert.equal(plan.totalDeleted, 0);
  assert.equal(plan.updated.every((item) => item.url.startsWith("https://www.careerspal.com/jobs/")), true);
});

test("an unchanged posting is not queued again", () => {
  const plan = planIndexNotifications({
    jobs: [job()],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(plan.totalUpdated, 0);
  assert.equal(plan.totalDeleted, 0);
  assert.equal(plan.skippedUnchanged, 1);
});

test("the queue follows newest published_at and then id", () => {
  const plan = planIndexNotifications({
    jobs: [
      job({ id: "newer", title: "Newer role", publishedAt: "2026-11-20T00:00:00.000Z" }),
      job({ id: "b", title: "Same day b", publishedAt: "2026-11-01T00:00:00.000Z" }),
      job({ id: "a", title: "Same day a", publishedAt: "2026-11-01T00:00:00.000Z" }),
    ],
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
    perRunCap: 10,
  });
  assert.deepEqual(plan.updated.map((item) => item.jobId), ["newer", "a", "b"]);
});

test("new public listings are queued before older never-sent listings", () => {
  const plan = planIndexNotifications({
    jobs: [
      job({ id: "older", title: "Older role", publishedAt: "2026-10-01T00:00:00.000Z" }),
      job({ id: "newer", title: "Newer role", publishedAt: "2026-11-20T00:00:00.000Z" }),
      job({ id: "middle", title: "Middle role", publishedAt: "2026-11-01T00:00:00.000Z" }),
      job({ id: "early", title: "Still premium", publishedAt: "2026-11-26T00:00:00.000Z", visibility: "noindex" }),
    ],
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
    perRunCap: 10,
  });
  assert.deepEqual(plan.updated.map((item) => item.jobId), ["newer", "middle", "older"]);
  assert.equal(plan.totalDeleted, 0);
});

test("a changed listing waits behind listings that were never sent", () => {
  const previous = job({ id: "changed", title: "Changed role", publishedAt: "2026-11-28T00:00:00.000Z" });
  const changed = job({
    id: "changed",
    title: "Changed role",
    publishedAt: "2026-11-28T00:00:00.000Z",
    salaryMax: 180000,
    salaryLabel: "$140k–$180k a year",
  });
  const plan = planIndexNotifications({
    jobs: [
      changed,
      job({ id: "older", title: "Older role", publishedAt: "2026-10-01T00:00:00.000Z" }),
      job({ id: "newer", title: "Newer role", publishedAt: "2026-11-20T00:00:00.000Z" }),
    ],
    jobsReadOk: true,
    scanComplete: true,
    history: [{
      url: canonicalJobUrl(previous),
      jobId: previous.id,
      type: "URL_UPDATED",
      fingerprint: indexFingerprint(previous),
      sentAt: "2026-11-13T00:00:00.000Z",
    }],
    historyReadOk: true,
    sentToday: 1,
    perRunCap: 10,
  });
  assert.deepEqual(plan.candidates.map((item) => item.jobId), ["newer", "older", "changed"]);
  assert.equal(plan.skippedUnchanged, 0);
});

test("the default daily cap is Google's 200 URL limit", () => {
  assert.equal(GOOGLE_INDEXING_DEFAULT_DAILY_QUOTA, 200);
  assert.equal(GOOGLE_INDEXING_PUBLISH_QUOTA_CEILING, 200);
  assert.equal(resolveIndexingDailyQuota(undefined), 200);
  assert.equal(resolveIndexingDailyQuota(""), 200);
  assert.equal(resolveIndexingDailyQuota("5"), 5);
  assert.equal(resolveIndexingDailyQuota("20"), 20);
  assert.equal(resolveIndexingDailyQuota("500"), 200);
  const jobs = Array.from({ length: 250 }, (_item, index) => job({
    id: `job-${String(index).padStart(3, "0")}`,
    title: `Role ${index}`,
    publishedAt: new Date(Date.parse("2026-11-01T00:00:00.000Z") + index * 60 * 60 * 1000).toISOString(),
  }));
  const plan = planIndexNotifications({
    jobs,
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
    perRunCap: 200,
  });
  assert.equal(plan.dailyQuota, 200);
  assert.equal(plan.batchUpdated, 200);
  assert.equal(plan.deferred, 50);
  assert.equal(plan.updated[0]?.jobId, "job-249");
  assert.equal(plan.updated[199]?.jobId, "job-050");
});

test("only a public job page is queued for Google", () => {
  const plan = planIndexNotifications({
    jobs: [
      job({ id: "public", title: "Public role", visibility: "job_posting" }),
      job({ id: "premium", title: "Still premium", visibility: "noindex" }),
      job({ id: "plain", title: "No posting", visibility: "public_without_posting" }),
      job({ id: "removed", title: "Removed", visibility: "gone" }),
    ],
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
  });
  assert.deepEqual(plan.updated.map((item) => item.jobId), ["public"]);
  const url = plan.updated[0]?.url || "";
  assert.equal(isIndexableJobPageUrl(url), true);
  assert.equal(url.startsWith("https://www.careerspal.com/jobs/"), true);
  assert.equal(isIndexableJobPageUrl("https://www.careerspal.com/"), false);
  assert.equal(isIndexableJobPageUrl("https://www.careerspal.com/jobs"), false);
  assert.equal(isIndexableJobPageUrl("https://www.careerspal.com/jobs/"), false);
});

test("a daily run does not queue URL_DELETED", () => {
  const closed = job({ id: "closed", title: "Closed role", visibility: "gone" });
  const plan = planIndexNotifications({
    jobs: [job({ id: "live", title: "Live role" }), closed],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent({ jobId: closed.id, url: canonicalJobUrl(closed) })],
    historyReadOk: true,
    sentToday: 0,
    includeDeletes: false,
  });
  assert.equal(plan.totalDeleted, 0);
  assert.equal(plan.batchDeleted, 0);
  assert.equal(plan.totalUpdated, 1);
});

test("approval accepts only canonical job URLs and fingerprints", () => {
  const fingerprint = indexFingerprint(job());
  const url = canonicalJobUrl(job());
  assert.equal(parseApproval({ items: [{ url, fingerprint, type: "URL_UPDATED" }] })?.length, 1);
  assert.equal(parseApproval({ items: [{ url: "https://example.com/jobs/role", fingerprint, type: "URL_UPDATED" }] }), null);
  assert.equal(parseApproval({ items: [] }), null);
});

test("salary, location, work mode, and slug changes queue a new update", () => {
  const history = [sent()];
  const base = { jobsReadOk: true, scanComplete: true, history, historyReadOk: true, sentToday: 1 };
  for (const next of [
    job({ salaryMax: 160000, salaryLabel: "$120k–$160k a year" }),
    job({ location: "Canada" }),
    job({ workMode: "Hybrid" }),
    job({ title: "Senior Revenue Operations Manager" }),
    job({ employmentType: "Contract" }),
    job({ applyUrl: "https://jobs.example.com/revops-2" }),
  ]) {
    const plan = planIndexNotifications({ ...base, jobs: [next] });
    assert.equal(plan.totalUpdated, 1, next.title + next.location + next.workMode);
    assert.notEqual(plan.updated[0]?.fingerprint, history[0]?.fingerprint);
  }
});

test("a description-only change is an update, and the same structured fields stay quiet", () => {
  const changed = planIndexNotifications({
    jobs: [job({ description: "Own the weekly forecast and the hiring plan." })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(changed.totalUpdated, 1);
  const same = planIndexNotifications({
    jobs: [job({ description: "Own the weekly   forecast." })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(same.totalUpdated, 0);
});

test("a removed or noindex job deletes only a URL we already announced", () => {
  const gone = planIndexNotifications({
    jobs: [job({ visibility: "gone" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(gone.totalDeleted, 1);
  assert.equal(gone.totalUpdated, 0);
  const missing = planIndexNotifications({
    jobs: [job({ id: "other", title: "Other role" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(missing.totalDeleted, 1);
  const neverSent = planIndexNotifications({
    jobs: [],
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
  });
  assert.equal(neverSent.totalDeleted, 0);
});

test("noindex deletes, a still-public page without JobPosting does not", () => {
  const noindex = planIndexNotifications({
    jobs: [job({ visibility: "noindex" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(noindex.totalDeleted, 1);
  const publicPage = planIndexNotifications({
    jobs: [job({ visibility: "public_without_posting" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(publicPage.totalDeleted, 0);
  assert.equal(publicPage.totalUpdated, 0);
  const pastSource = planIndexNotifications({
    jobs: [job({ visibility: "past_source" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(pastSource.totalDeleted, 1);
  assert.equal(pastSource.totalUpdated, 0);
});

test("a title change updates the new canonical URL and keeps the old alias", () => {
  const plan = planIndexNotifications({
    jobs: [job({ title: "Senior Revenue Operations Manager" })],
    jobsReadOk: true,
    scanComplete: true,
    history: [sent()],
    historyReadOk: true,
    sentToday: 1,
  });
  assert.equal(plan.totalUpdated, 1);
  assert.match(plan.updated[0]?.url || "", /senior-revenue-operations-manager--job-1$/);
  assert.equal(plan.totalDeleted, 0);
});

test("a failed or empty read never queues a deletion", () => {
  const history = [sent()];
  for (const input of [
    { jobs: null, jobsReadOk: false, scanComplete: false },
    { jobs: [], jobsReadOk: true, scanComplete: true },
    { jobs: [job({ visibility: "gone" })], jobsReadOk: true, scanComplete: false },
  ]) {
    const plan = planIndexNotifications({
      ...input,
      history,
      historyReadOk: input.jobsReadOk,
      sentToday: 1,
    });
    assert.equal(plan.totalDeleted, 0);
    assert.equal(plan.deleted.length, 0);
  }
});

test("an incomplete description scan still queues updates and skips deletes", () => {
  const plan = planIndexNotifications({
    jobs: [job(), job({ id: "job-2", title: "Closed role", visibility: "gone" })],
    jobsReadOk: true,
    scanComplete: false,
    history: [sent({ jobId: "job-2", url: "https://www.careerspal.com/jobs/closed-role--job-2" })],
    historyReadOk: true,
    sentToday: 0,
  });
  assert.equal(plan.aborted, null);
  assert.equal(plan.totalUpdated, 1);
  assert.equal(plan.totalDeleted, 0);
  assert.equal(plan.liveSending, false);
});

test("missing notification history is not a successful backfill", () => {
  const plan = planIndexNotifications({
    jobs: [job()],
    jobsReadOk: true,
    scanComplete: true,
    history: null,
    historyReadOk: false,
    sentToday: 0,
  });
  assert.equal(plan.aborted, "notifications_unavailable");
  assert.equal(plan.totalUpdated, 0);
  assert.equal(plan.totalDeleted, 0);
  assert.equal(plan.liveSending, false);
});

test("the batch stays inside the daily quota and the per-run cap", () => {
  const jobs = Array.from({ length: 50 }, (_item, index) => job({ id: `job-${index}`, title: `Role ${index}` }));
  const capped = planIndexNotifications({
    jobs,
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 0,
    dailyQuota: 200,
    perRunCap: 40,
  });
  assert.equal(capped.totalUpdated, 50);
  assert.equal(capped.batchUpdated, 40);
  assert.equal(capped.deferred, 10);
  const nearQuota = planIndexNotifications({
    jobs,
    jobsReadOk: true,
    scanComplete: true,
    history: [],
    historyReadOk: true,
    sentToday: 190,
    dailyQuota: 200,
    perRunCap: 40,
  });
  assert.equal(nearQuota.batchUpdated, 10);
  assert.equal(nearQuota.deferred, 40);
});

test("the daily indexing schedule is a separate URL_UPDATED post", () => {
  const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as {
    schedules: Record<string, { schedule: string; timezone: string; path: string; requestMethod: string }>;
  };
  const path = "/api/cron/google-indexing?live=1&daily=1&dailyQuota=200";
  const expected = [
    ["google-indexing-0415", "15 4 * * *"],
    ["google-indexing-0515", "15 5 * * *"],
    ["google-indexing-0615", "15 6 * * *"],
    ["google-indexing-0715", "15 7 * * *"],
    ["google-indexing-0815", "15 8 * * *"],
  ] as const;
  for (const [name, cron] of expected) {
    const schedule = config.schedules[name];
    assert.equal(schedule.schedule, cron);
    assert.equal(schedule.timezone, "Europe/Bratislava");
    assert.equal(schedule.requestMethod, "POST");
    assert.equal(schedule.path, path);
  }
  const workflow = readFileSync(new URL("../../../.github/workflows/careerspal-greenhouse-daily.yml", import.meta.url), "utf8");
  assert.equal(workflow.includes("google-indexing-0415"), false);
  assert.equal(workflow.includes("live=1"), false);
});
