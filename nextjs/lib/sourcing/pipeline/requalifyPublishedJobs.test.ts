import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { requalifyPublishedSourcedJobs } from "./requalifyPublishedJobs";
import { currentQualificationRulesId } from "../qualificationRules";

function catalogSb(count: number) {
  const rows = Array.from({ length: count }, (_, index) => ({
    id: `c${String(index + 1).padStart(4, "0")}`,
    source_id: "s1",
    external_job_id: String(1000 + index),
    published_job_id: `j${index + 1}`,
    qualification_rules_id: "v0:85:greenhouse",
  }));
  return {
    from() {
      let from = 0;
      let to = rows.length - 1;
      const q = {
        select() {
          return q;
        },
        not() {
          return q;
        },
        order() {
          return q;
        },
        range(start: number, end: number) {
          from = start;
          to = end;
          return q;
        },
        eq() {
          return q;
        },
        then(onFulfilled: (value: { data: unknown; error: null }) => unknown) {
          return Promise.resolve({
            data: rows.slice(from, to + 1),
            error: null,
          }).then(onFulfilled);
        },
      };
      return q;
    },
  };
}

test("re-qualification stays dry-run until apply is explicit", async () => {
  const out = await requalifyPublishedSourcedJobs(catalogSb(1) as never, { apply: false });
  assert.equal(out.apply, false);
  assert.equal(out.processed, 1);
  assert.equal(out.stale, 1);
  assert.equal(out.currentRulesId, currentQualificationRulesId());
});

test("dry-run re-qualification counts the whole published catalog, including more than 500 roles", async () => {
  const out = await requalifyPublishedSourcedJobs(catalogSb(677) as never, { apply: false });
  assert.equal(out.processed, 677);
  assert.equal(out.stale, 677);
  assert.equal(out.remaining, 677);
  assert.equal(out.done, false);
});

test("the separate re-qualification path forces parse and freshness and does not change the rules", () => {
  const source = readFileSync(new URL("./requalifyPublishedJobs.ts", import.meta.url), "utf8");
  const script = readFileSync(new URL("../../../scripts/requalify-published.ts", import.meta.url), "utf8");
  const scoring = readFileSync(new URL("../evaluation/scoring.ts", import.meta.url), "utf8");
  assert.match(source, /forceRequalify: true/);
  assert.match(source, /skipUnchangedPublished: false/);
  assert.match(source, /reparseExternalIds: externalIds/);
  assert.match(source, /externalJobIds: externalIds/);
  assert.match(source, /loadAllPublishedCandidates/);
  assert.equal(source.includes("Math.min(500"), false);
  assert.match(script, /while \(!done\)/);
  assert.equal(source.includes("SOURCING_AUTO_PUBLISH_SCORE"), false);
  assert.match(scoring, /export function scoreCandidate/);
});
