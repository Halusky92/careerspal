import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ALERT_JOB_MAX,
  ALERT_JOB_PAGE,
  alertJobsKeysetFilter,
  alertJobsLookbackFilter,
  alertJobsSince,
  loadAllTableRows,
  loadPublishedAlertJobs,
  type AlertJobsClient,
} from "./loadAlertJobs";

type Row = { id: string; published_at: string };

function sortRows(rows: Row[]) {
  return [...rows].sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
}

function afterCursor(rows: Row[], cursor: { published_at: string; id: string } | null) {
  if (!cursor) return rows;
  return rows.filter(
    (row) => row.published_at < cursor.published_at || (row.published_at === cursor.published_at && row.id > cursor.id),
  );
}

function fakeJobsClient(rows: Row[], pageLog: Array<{ limit: number; filters: string[] }>): AlertJobsClient {
  return {
    from() {
      const filters: string[] = [];
      const query = {
        eq() {
          return query;
        },
        or(filter: string) {
          filters.push(filter);
          return query;
        },
        order() {
          return query;
        },
        async limit(count: number) {
          pageLog.push({ limit: count, filters: [...filters] });
          const keyset = filters.find((filter) => filter.includes("id.gt."));
          const cursor = keyset
            ? {
                published_at: keyset.match(/published_at\.lt\.([^,]+)/)?.[1] || "",
                id: keyset.match(/id\.gt\.([^,]+)/)?.[1] || "",
              }
            : null;
          const page = afterCursor(sortRows(rows), cursor).slice(0, count);
          return { data: page, error: null };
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
  assert.equal(
    alertJobsKeysetFilter({ id: "job-2", published_at: "2026-12-29T00:00:00.000Z" }),
    "published_at.lt.2026-12-29T00:00:00.000Z,and(published_at.eq.2026-12-29T00:00:00.000Z,id.gt.job-2)",
  );
});

test("keyset paging keeps every listing once, including ties and a row past the old 80-job cap", async () => {
  const rows = Array.from({ length: 90 }, (_, index) => ({
    id: `job-${String(index + 1).padStart(3, "0")}`,
    published_at: index < 3 ? "2026-12-29T12:00:00.000Z" : `2026-12-28T00:00:${String(index).padStart(2, "0")}.000Z`,
  }));
  const pages: Array<{ limit: number; filters: string[] }> = [];
  const loaded = await loadPublishedAlertJobs<Row>(fakeJobsClient(rows, pages), {
    select: "id,published_at",
    since: alertJobsSince(new Date("2026-12-30T00:00:00.000Z"), 8),
    pageSize: 40,
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal(loaded.jobs.length, 90);
  assert.equal(new Set(loaded.jobs.map((job) => job.id)).size, 90);
  assert.equal(loaded.jobs.some((job) => job.id === "job-081"), true);
  assert.deepEqual(
    loaded.jobs.slice(0, 3).map((job) => job.id),
    ["job-001", "job-002", "job-003"],
  );
  assert.equal(pages.length, 3);
  assert.match(pages[1]?.filters.join(" ") || "", /id\.gt\.job-/);
});

test("a newer insert between pages does not skip or repeat an older listing", async () => {
  const rows: Row[] = [
    { id: "b", published_at: "2026-12-29T00:00:00.000Z" },
    { id: "c", published_at: "2026-12-28T00:00:00.000Z" },
    { id: "d", published_at: "2026-12-27T00:00:00.000Z" },
  ];
  let reads = 0;
  const client: AlertJobsClient = {
    from() {
      const filters: string[] = [];
      const query = {
        eq() {
          return query;
        },
        or(filter: string) {
          filters.push(filter);
          return query;
        },
        order() {
          return query;
        },
        async limit(count: number) {
          reads += 1;
          if (reads === 2) rows.unshift({ id: "a", published_at: "2026-12-30T00:00:00.000Z" });
          const keyset = filters.find((filter) => filter.includes("id.gt."));
          const cursor = keyset
            ? {
                published_at: keyset.match(/published_at\.lt\.([^,]+)/)?.[1] || "",
                id: keyset.match(/id\.gt\.([^,]+)/)?.[1] || "",
              }
            : null;
          return { data: afterCursor(sortRows(rows), cursor).slice(0, count), error: null };
        },
      };
      return { select: () => query };
    },
  };
  const loaded = await loadPublishedAlertJobs<Row>(client, {
    select: "id,published_at",
    pageSize: 2,
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.deepEqual(
    loaded.jobs.map((job) => job.id),
    ["b", "c", "d"],
  );
});

test("an exact page-cap window succeeds when no later row exists", async () => {
  const rows = Array.from({ length: 4 }, (_, index) => ({
    id: `job-${index + 1}`,
    published_at: `2026-12-2${index}T00:00:00.000Z`,
  }));
  const loaded = await loadPublishedAlertJobs<Row>(fakeJobsClient(rows, []), {
    select: "id,published_at",
    pageSize: 2,
    maxRows: 4,
  });
  assert.equal(loaded.ok, true);
  if (!loaded.ok) return;
  assert.equal(loaded.jobs.length, 4);
});

test("a full last page at the cap fails when another listing remains", async () => {
  const rows = Array.from({ length: 5 }, (_, index) => ({
    id: `job-${index + 1}`,
    published_at: `2026-12-2${index}T00:00:00.000Z`,
  }));
  const loaded = await loadPublishedAlertJobs<Row>(fakeJobsClient(rows, []), {
    select: "id,published_at",
    pageSize: 2,
    maxRows: 4,
  });
  assert.equal(loaded.ok, false);
  if (loaded.ok) return;
  assert.match(loaded.error, /page cap/);
});

test("alert recipient tables are read past the first page", async () => {
  const rows = Array.from({ length: 5 }, (_, index) => ({ id: `alert-${index + 1}` }));
  const client: AlertJobsClient = {
    from() {
      const query = {
        order() {
          return query;
        },
        async range(from: number, to: number) {
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return { select: () => query };
    },
  };
  const loaded = await loadAllTableRows<{ id: string }>(client, "alerts", "id", "id", 2);
  assert.equal(loaded.error, null);
  assert.deepEqual(
    loaded.data.map((row) => row.id),
    ["alert-1", "alert-2", "alert-3", "alert-4", "alert-5"],
  );
});

test("digest and inbox keep the short note, cadence, niche check, and no Apply URL", () => {
  const digest = readFileSync(new URL("./sendDigest.ts", import.meta.url), "utf8");
  const inbox = readFileSync(new URL("../../app/api/alerts/inbox/route.ts", import.meta.url), "utf8");
  const loader = readFileSync(new URL("./loadAlertJobs.ts", import.meta.url), "utf8");
  assert.match(digest, /loadPublishedAlertJobs/);
  assert.match(inbox, /loadPublishedAlertJobs/);
  assert.match(digest, /alertJobIsOnNiche/);
  assert.match(inbox, /alertJobIsOnNiche/);
  assert.match(inbox, /withAlertJobDescriptions/);
  assert.match(digest, /loadAllTableRows/);
  assert.equal(digest.includes(".limit(trial ? 40 : 80)"), false);
  assert.equal(digest.includes(".limit(80)"), false);
  assert.equal(inbox.includes(".limit(80)"), false);
  assert.equal(digest.includes("apply_url"), false);
  assert.equal(inbox.includes("apply_url"), false);
  assert.match(inbox, /inboxCard/);
  assert.match(inbox, /private, no-store/);
  assert.match(digest, /DIGEST_NOTE_LIMIT = 3/);
  assert.match(digest, /if \(cadence === "daily" && !paid && !trial\) continue/);
  assert.match(digest, /if \(cadence === "weekly" && paid && !trial\) continue/);
  assert.equal(loader.includes("apply_url"), false);
  assert.equal(ALERT_JOB_PAGE, 200);
  assert.equal(ALERT_JOB_MAX, 2000);
});
