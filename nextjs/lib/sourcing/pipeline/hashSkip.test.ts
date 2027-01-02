import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { currentQualificationRulesId } from "../qualificationRules";
import {
  canSkipPublishedDetailFetch,
  canSkipUnchangedPublished,
  recordVerifiedLastSeen,
  verifiedSighting,
} from "./hashSkip";

const current = currentQualificationRulesId();

test("unchanged published hash skips parse unless the board, role, or rules require a full pass", () => {
  const base = {
    hasCandidate: true,
    published: true,
    previousHash: "abc",
    nextHash: "abc",
    candidateHash: "abc",
    storedRulesId: current,
  };
  assert.equal(canSkipUnchangedPublished(base), true);
  assert.equal(canSkipUnchangedPublished({ ...base, hasCandidate: false }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, nextHash: "xyz" }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, boardPartial: true }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, returnedAfterAbsence: true }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, storedRulesId: "v0:85:greenhouse" }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, storedRulesId: null }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, storedRulesId: "" }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, forceRequalify: true }), false);
  assert.equal(canSkipUnchangedPublished({ ...base, published: false }), false);
});

test("Greenhouse detail fetch is not skipped on updated_at alone", () => {
  assert.equal(
    canSkipPublishedDetailFetch({
      published: true,
      hasCandidate: true,
      storedHash: "abc",
      candidateHash: "abc",
      storedUpdatedAt: "2026-12-15T17:31:45-05:00",
      listUpdatedAt: "2026-12-15T17:31:45-05:00",
      storedRulesId: current,
    }),
    false,
  );
  assert.equal(
    canSkipPublishedDetailFetch({
      published: true,
      hasCandidate: true,
      storedHash: "abc",
      candidateHash: "abc",
      listHash: "abc",
      storedRulesId: current,
    }),
    true,
  );
  assert.equal(
    canSkipPublishedDetailFetch({
      published: true,
      hasCandidate: true,
      storedHash: "abc",
      candidateHash: "abc",
      listHash: "abc",
      storedRulesId: null,
    }),
    false,
  );
});

test("Greenhouse ingest always refreshes published ids instead of trusting list updated_at", () => {
  const source = readFileSync(new URL("./greenhouseSteps.ts", import.meta.url), "utf8");
  assert.match(source, /Published Greenhouse roles always fetch detail/);
  assert.equal(source.includes("listUpdatedAt: job.updated_at"), false);
  assert.match(source, /evaluateUnverifiedPublishedCandidates/);
  assert.match(source, /if \(c\.published_job_id\) stampedIds\.push\(c\.id\)/);
});

test("last_seen_at writes only after a successful verified sighting", async () => {
  assert.equal(
    verifiedSighting({
      boardSucceeded: true,
      externalJobId: "101",
      liveExternalIds: new Set(["101"]),
    }),
    true,
  );
  assert.equal(
    verifiedSighting({
      boardSucceeded: true,
      boardPartial: true,
      externalJobId: "101",
      liveExternalIds: new Set(["101"]),
    }),
    false,
  );
  assert.equal(
    verifiedSighting({
      boardSucceeded: false,
      externalJobId: "101",
      liveExternalIds: new Set(["101"]),
    }),
    false,
  );

  const writes: Array<{ table: string; payload: Record<string, unknown> }> = [];
  const sb = {
    from(table: string) {
      return {
        update(payload: Record<string, unknown>) {
          return {
            in() {
              return {
                eq() {
                  writes.push({ table, payload });
                  return Promise.resolve({ error: null });
                },
                then(onFulfilled: (value: { error: null }) => unknown) {
                  writes.push({ table, payload });
                  return Promise.resolve({ error: null }).then(onFulfilled);
                },
              };
            },
          };
        },
      };
    },
  };
  await recordVerifiedLastSeen(sb as never, {
    candidateIds: ["c1"],
    jobIds: ["j1"],
    rawIds: ["r1"],
    seenAt: "2027-01-02T10:00:00.000Z",
  });
  assert.deepEqual(
    writes.map((write) => write.table),
    ["sourcing_sourced_jobs_raw", "sourcing_sourced_job_candidates", "jobs"],
  );
  assert.equal(writes[2]?.payload.last_seen_at, "2027-01-02T10:00:00.000Z");
});
