import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ALERT_JOB_MAX,
  ALERT_JOB_PAGE,
  alertJobsLookbackFilter,
  alertJobsSince,
  loadPublishedAlertJobs,
  type AlertJobsClient,
} from "./loadAlertJobs";

type Row = { id: string; published_at: string };

function fakeClient(rows: Row[], pageLog: Array<{ from: number; to: number; filter: string | null }>): AlertJobsClient {
  return {
    from() {
      let filter: string | null = null;
      const query = {
        eq() {
          return query;
        },
        or(filters: string) {
          filter = filters;
          return query;
        },
        order() {
          return query;
        },
        async range(from: number, to: number) {
          pageLog.push({ from, to, filter });
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return {
        select() {
          return query;
        },
      };
    },
  };
}

test("the lookback keeps source time, publish time, and created time", () => {
  const since = alertJobsSince(new Date("2026-12-30T12:00:00.000Z"), 8);
  assert.equal(since.iso, "2026-12-22T12:00:00.000Z");
  assert.equal(
    alertJobsLookbackFilter(since),
    `timestamp.gte.${since.ms},published_at.gte.${since.iso},created_at.gte.${since.iso}`,
  );
});

test("paging keeps a listing past the old 80-job cap", async () => {
  const rows = Array.from({ length: 90 }, (_, index) => ({
    id: `job-${String(index + 1).padStart(3, "0")}`,
    published_at: "2026-12-29T00:00:00.000Z",
  }));
  const pages: Array<{ from: number; to: number; filter: string | null }> = [];
  const loaded = await loadPublishedAlertJobs<Row>(fakeClient(rows, pages), {
    select: "id,published_at",
    since: alertJobsSince(new Date("2026-12-30T00:00:00.000Z"), 8),
    pageSize: 40,
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal(loaded.jobs.length, 90);
  assert.equal(loaded.jobs[80]?.id, "job-081");
  assert.equal(pages.length, 3);
  assert.match(pages[0]?.filter || "", /published_at\.gte\./);
});

test("a full last page at the cap fails instead of dropping later listings", async () => {
  const rows = Array.from({ length: 6 }, (_, index) => ({
    id: `job-${index + 1}`,
    published_at: "2026-12-29T00:00:00.000Z",
  }));
  const loaded = await loadPublishedAlertJobs<Row>(fakeClient(rows, []), {
    select: "id,published_at",
    pageSize: 2,
    maxRows: 4,
  });
  assert.equal(loaded.ok, false);
  if (loaded.ok) return;
  assert.match(loaded.error, /page cap/);
});

test("digest and inbox no longer stop at 80 published jobs", () => {
  const digest = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  const inbox = readFileSync(new URL("../../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  assert.match(digest, /loadPublishedAlertJobs/);
  assert.match(inbox, /loadPublishedAlertJobs/);
  assert.equal(digest.includes(".limit(trial ? 40 : 80)"), false);
  assert.equal(digest.includes(".limit(80)"), false);
  assert.equal(inbox.includes(".limit(80)"), false);
  assert.match(digest, /DIGEST_NOTE_LIMIT = 3/);
  assert.equal(ALERT_JOB_PAGE, 200);
  assert.equal(ALERT_JOB_MAX, 2000);
});
