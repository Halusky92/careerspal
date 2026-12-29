import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { currencyAcceptedForPublishList, currencyNeedsSeparateReview } from "./currency";
import {
  handoffPublishPlan,
  parseApprovedList,
  restoreBoardEnabledAfterHandoff,
  selectApprovedForPublish,
} from "./handoff";
import { candidateIdentity, identityKey } from "./identity";
import { sliceForDay } from "./slice";
import { historicalMonitoringEnabled, historicalPublishEnabled } from "./switches";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

test("candidate identity requires ATS, slug, region, and job ID", () => {
  assert.equal(candidateIdentity({ ats: "greenhouse", slug: "comfrt", region: "default", jobId: "1" })?.jobId, "1");
  assert.equal(candidateIdentity({ ats: "greenhouse", slug: "comfrt", jobId: "1" }), null);
  assert.equal(candidateIdentity({ ats: "greenhouse", slug: "comfrt", region: "default" }), null);
  assert.equal(candidateIdentity({ slug: "comfrt", region: "default", jobId: "1" }), null);
  const left = candidateIdentity({ ats: "lever", slug: "prima", region: "eu", jobId: "abc" });
  const right = candidateIdentity({ ats: "lever", slug: "prima", region: "default", jobId: "abc" });
  assert.ok(left && right);
  assert.notEqual(identityKey(left), identityKey(right));
});

test("USD GBP CAD EUR and AUD stay on the publish list; other currencies need separate review", () => {
  for (const currency of ["USD", "GBP", "CAD", "EUR", "AUD"]) {
    assert.equal(currencyAcceptedForPublishList(currency), true, currency);
    assert.equal(currencyNeedsSeparateReview(currency), false, currency);
  }
  assert.equal(currencyNeedsSeparateReview("CHF"), true);
  assert.equal(currencyAcceptedForPublishList("CHF"), false);
});

test("an unapproved candidate cannot publish during handoff", () => {
  const approved = parseApprovedList([
    { ats: "greenhouse", slug: "comfrt", region: "default", job_id: "approved-1" },
  ]);
  const boardCandidates = [
    { ats: "greenhouse", slug: "comfrt", region: "default", jobId: "approved-1" },
    { ats: "greenhouse", slug: "comfrt", region: "default", jobId: "other-2" },
    { ats: "greenhouse", slug: "comfrt", region: "eu", jobId: "approved-1" },
  ];
  const selected = selectApprovedForPublish(boardCandidates, approved);
  assert.deepEqual(selected.map((row) => row.jobId), ["approved-1"]);
  const plan = handoffPublishPlan({ approved, boardCandidates });
  assert.deepEqual(plan.publishExternalJobIds, ["approved-1"]);
  assert.equal(plan.unrestrictedBoardPublish, false);
  assert.equal(plan.callPublish, true);
  assert.equal(plan.blockedIdentities.some((row) => row.jobId === "other-2"), true);
  assert.equal(plan.publishIdentities.some((row) => row.jobId === "other-2"), false);
  assert.equal(plan.publishIdentities.some((row) => row.region === "eu"), false);
});

test("an empty approval list publishes nothing", () => {
  const plan = handoffPublishPlan({
    approved: [],
    boardCandidates: [{ ats: "ashby", slug: "render", region: "default", jobId: "5748" }],
  });
  assert.deepEqual(plan.publishExternalJobIds, []);
  assert.equal(plan.callPublish, false);
  assert.equal(plan.unrestrictedBoardPublish, false);
  assert.equal(plan.blockedIdentities.length, 1);
});

test("an approval row without region is ignored", () => {
  const approved = parseApprovedList([{ ats: "greenhouse", slug: "comfrt", job_id: "approved-1" }]);
  assert.equal(approved.length, 0);
  const plan = handoffPublishPlan({
    approved,
    boardCandidates: [{ ats: "greenhouse", slug: "comfrt", region: "default", jobId: "approved-1" }],
  });
  assert.equal(plan.callPublish, false);
  assert.deepEqual(plan.publishExternalJobIds, []);
});

test("enabling a new board during handoff does not leave it on unrestricted nightly publish", () => {
  assert.equal(restoreBoardEnabledAfterHandoff(false), false);
  assert.equal(restoreBoardEnabledAfterHandoff(true), true);
});

test("seven-day slice covers the registry without overlap", () => {
  const boards = Array.from({ length: 14 }, (_, index) => index);
  const seen = new Set<number>();
  for (let day = 0; day < 7; day += 1) {
    for (const board of sliceForDay(boards, day)) {
      assert.equal(seen.has(board), false);
      seen.add(board);
    }
  }
  assert.equal(seen.size, 14);
});

test("scanner and publish off switches", () => {
  assert.equal(historicalMonitoringEnabled({ HISTORICAL_ATS_MONITORING: "0" }), false);
  assert.equal(historicalMonitoringEnabled({}), true);
  assert.equal(historicalPublishEnabled({}), false);
  assert.equal(historicalPublishEnabled({ HISTORICAL_ATS_PUBLISH: "1" }), true);
});

test("this change does not add a Vercel schedule that can start the scanner", () => {
  const vercel = readFileSync(join(ROOT, "vercel.json"), "utf8");
  assert.equal(vercel.includes("historical-ats-monitoring-0000"), false);
  assert.equal(vercel.includes("/api/cron/dispatch-github/historical"), false);
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-monitoring.yml"), "utf8");
  assert.equal(workflow.includes("workflow_dispatch"), true);
  assert.equal(/\bschedule:/.test(workflow), false);
  const handoff = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-handoff.yml"), "utf8");
  assert.equal(/\bschedule:/.test(handoff), false);
});

test("scanner source does not publish or call AI or Tavily", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(source.includes("autoPublishEligibleCandidates"), false);
  assert.equal(source.includes("publishSourceNow"), false);
  assert.equal(source.includes("closeMissingJobs"), false);
  assert.equal(source.includes("syncPublishedJobs"), false);
  assert.equal(source.includes("TAVILY_API_KEY"), false);
  assert.equal(source.includes("api.tavily.com"), false);
  assert.equal(/from ["'].*gemini|openai|anthropic/i.test(source), false);
});

test("handoff source publishes only approved identities and skips close/sync", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-handoff.ts"), "utf8");
  assert.equal(source.includes("externalJobIds: plan.publishExternalJobIds"), true);
  assert.equal(source.includes("candidateIds: plan.publishCandidateIds"), true);
  assert.equal(source.includes("if (!plan.callPublish)"), true);
  assert.equal(source.includes("run-greenhouse-local"), false);
  assert.equal(source.includes("publishSourceNow"), false);
  assert.equal(source.includes("closeMissingJobs"), false);
  assert.equal(source.includes("syncPublishedJobs"), false);
  assert.equal(source.includes("restoreBoardEnabledAfterHandoff"), true);
});
