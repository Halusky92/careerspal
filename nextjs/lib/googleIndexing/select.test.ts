import assert from "node:assert/strict";
import test from "node:test";
import { toIndexSnapshot } from "./snapshot";
import { HOURLY_EARLY_ACCESS_AUTOMATION, descriptionIdsForRun, digestIsCurrent, leftEarlyAccessWindow, type IndexDigest, type SlimIndexRow } from "./select";

const now = Date.parse("2026-11-26T20:00:00.000Z");

function row(partial: Partial<SlimIndexRow> = {}): SlimIndexRow {
  return {
    id: "job-1",
    title: "Revenue Operations Manager",
    location: "Remote - US",
    remote_policy: "Remote",
    type: "Full-time",
    salary: "$120k–$150k a year",
    timestamp: now - 3 * 24 * 60 * 60 * 1000,
    published_at: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
    updated_at: "2026-11-20T00:00:00.000Z",
    category: "Operations",
    apply_url: "https://jobs.example.com/revops",
    status: "published",
    content_hash: "hash-a",
    companies: { name: "Example" },
    ...partial,
  };
}

test("hourly automation stays off and the window is the hour after Premium", () => {
  assert.equal(HOURLY_EARLY_ACCESS_AUTOMATION, false);
  const justPublic = row({ published_at: new Date(now - 24 * 60 * 60 * 1000 - 30 * 60 * 1000).toISOString() });
  const stillEarly = row({ published_at: new Date(now - 2 * 60 * 60 * 1000).toISOString() });
  assert.equal(leftEarlyAccessWindow(justPublic, now), true);
  assert.equal(leftEarlyAccessWindow(stillEarly, now), false);
});

test("a role on the board is indexed without waiting out the email window", () => {
  const listed = Date.parse("2026-12-11T00:30:00+01:00");
  const at25h = listed + 25 * 60 * 60 * 1000;
  const at72h = listed + 72 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const job = row({
    id: "after-cutoff",
    published_at: new Date(listed).toISOString(),
    timestamp: listed,
    created_at: new Date(listed).toISOString(),
  });
  assert.equal(leftEarlyAccessWindow(job, at25h), false);
  assert.deepEqual(descriptionIdsForRun([job], new Map(), at25h, 10), ["after-cutoff"]);
  assert.equal(leftEarlyAccessWindow(job, at72h), true);
  assert.deepEqual(descriptionIdsForRun([job], new Map(), at72h, 10), ["after-cutoff"]);
  const duringNewLabel = listed + 80 * 60 * 60 * 1000;
  assert.equal(leftEarlyAccessWindow(job, duringNewLabel), false);
  assert.deepEqual(descriptionIdsForRun([job], new Map(), duringNewLabel, 10), ["after-cutoff"]);
});

test("descriptions are read for a new live role and skipped for a fresh digest", () => {
  const early = row({ id: "early", published_at: new Date(now - 60 * 60 * 1000).toISOString(), timestamp: now });
  const fresh = row({ id: "fresh" });
  const stale = row({ id: "stale", updated_at: "2026-11-26T00:00:00.000Z" });
  const digest = new Map<string, IndexDigest>([
    ["fresh", {
      jobId: "fresh",
      updatedAt: "2026-11-20T00:00:00.000Z",
      contentHash: "hash-a",
      descriptionSha: "abc",
      visibility: "job_posting",
      early: false,
    }],
  ]);
  const ids = descriptionIdsForRun([early, fresh, stale], digest, now, 10);
  assert.deepEqual(ids, ["early", "stale"]);
});

test("description reads follow the newest published role", () => {
  const ids = descriptionIdsForRun([
    row({ id: "newer", published_at: "2026-11-20T00:00:00.000Z" }),
    row({ id: "older", published_at: "2026-11-01T00:00:00.000Z" }),
    row({ id: "same", published_at: "2026-11-01T00:00:00.000Z" }),
  ], new Map(), now, 10);
  assert.deepEqual(ids, ["newer", "older", "same"]);
});

test("a live sourced role marked noindex is read again", () => {
  const old = row({
    origin: "greenhouse",
    timestamp: Date.parse("2025-05-03T00:00:00.000Z"),
    published_at: "2025-05-03T00:00:00.000Z",
    created_at: "2025-05-03T00:00:00.000Z",
  });
  const digest: IndexDigest = {
    jobId: old.id,
    updatedAt: old.updated_at || "",
    contentHash: old.content_hash || "",
    descriptionSha: "abc",
    visibility: "noindex",
    early: false,
  };
  assert.equal(digestIsCurrent(old, digest, now), false);
  const posted = toIndexSnapshot({
    ...old,
    description: "Own RevOps systems and reporting.",
  });
  assert.equal(posted.visibility, "past_source");
  assert.equal(posted.publishedAt, old.published_at);
});

test("a role without a real JobPosting is not indexed", () => {
  const posted = toIndexSnapshot({
    ...row(),
    description: "Own RevOps systems and reporting.",
  });
  assert.equal(posted.visibility, "job_posting");
  const noCountry = toIndexSnapshot({
    ...row(),
    location: "Remote",
    description: "Own the weekly forecast.",
  });
  assert.equal(noCountry.visibility, "public_without_posting");
  const early = toIndexSnapshot({
    ...row(),
    published_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    timestamp: Date.now(),
    description: "Own RevOps systems and reporting.",
  });
  assert.equal(early.visibility, "job_posting");
  const oldSource = toIndexSnapshot({
    ...row(),
    timestamp: Date.parse("2025-05-03T00:00:00.000Z"),
    published_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    description: "Own RevOps systems and reporting.",
  });
  assert.equal(oldSource.visibility, "past_source");
  const oldWithoutCountry = toIndexSnapshot({
    ...row(),
    location: "Remote",
    remote_policy: "Remote",
    timestamp: Date.parse("2025-05-03T00:00:00.000Z"),
    published_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    description: "Own the weekly forecast.",
  });
  assert.equal(oldWithoutCountry.visibility, "past_source");
});
