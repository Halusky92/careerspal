import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { requalifyPublishedSourcedJobs } from "./requalifyPublishedJobs";
import { currentQualificationRulesId } from "../qualificationRules";

test("re-qualification stays dry-run until apply is explicit", async () => {
  const sb = {
    from() {
      return {
        select() {
          return this;
        },
        not() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return this;
        },
        eq() {
          return this;
        },
        then(onFulfilled: (value: { data: unknown; error: null }) => unknown) {
          return Promise.resolve({
            data: [
              {
                id: "c1",
                source_id: "s1",
                external_job_id: "101",
                published_job_id: "j1",
                qualification_rules_id: "v0:85:greenhouse",
              },
            ],
            error: null,
          }).then(onFulfilled);
        },
      };
    },
  };
  const out = await requalifyPublishedSourcedJobs(sb as never, { apply: false });
  assert.equal(out.apply, false);
  assert.equal(out.processed, 1);
  assert.equal(out.stale, 1);
  assert.equal(out.currentRulesId, currentQualificationRulesId());
});

test("the separate re-qualification path forces parse and freshness and does not change the rules", () => {
  const source = readFileSync(new URL("./requalifyPublishedJobs.ts", import.meta.url), "utf8");
  const scoring = readFileSync(new URL("../evaluation/scoring.ts", import.meta.url), "utf8");
  assert.match(source, /forceRequalify: true/);
  assert.match(source, /skipUnchangedPublished: false/);
  assert.match(source, /reparseExternalIds: externalIds/);
  assert.equal(source.includes("SOURCING_AUTO_PUBLISH_SCORE"), false);
  assert.match(scoring, /export function scoreCandidate/);
});
