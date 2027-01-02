import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { parseActivationList } from "./activation";
import { currencyAcceptedForPublishList, currencyNeedsSeparateReview } from "./currency";
import { derivergeBoardsFromDirectory, refreshDeriverge, shouldRefreshDeriverge } from "./deriverge";
import {
  boardsForScan,
  boardsFromDiscoveryRows,
  enqueuePriority,
  growRegistry,
  mergeRegistry,
  parseDerivergeDirectory,
  remainingPriority,
} from "./registry";
import {
  handoffPublishPlan,
  parseApprovedList,
  restoreBoardEnabledAfterHandoff,
  selectApprovedForPublish,
} from "./handoff";
import { candidateIdentity, identityKey } from "./identity";
import { boardsNeedingRecovery, shouldSkipHandoffForOpenRun } from "./recovery";
import { sliceForDay } from "./slice";
import { mergeSnapshots, temporaryBoardError } from "./snapshots";
import {
  alreadyPublished,
  autoHandoffReadiness,
  deferredOffersFromQueue,
  duplicateOffersFromQueue,
  mergeLedger,
  companyAddedReason,
  morningReportMarkdown,
  nightlyPipelineHasStarted,
  offerAddedReason,
  rejectedCompaniesFromOffers,
  parseSelectedCompanies,
  recheckThroughPublishGate,
  selectedCompaniesFromScan,
} from "./autoHandoff";
import { evaluateHistoricalCandidate } from "./evaluate";
import {
  buildHandoffSummaryEmail,
  handoffMailRecipients,
  keepSummaryEmailSentRecord,
} from "./handoffMail";
import {
  mergePublishedToday,
  offersPublishedEarlierToday,
  publishedOfferStillCurrent,
} from "./publishedCurrent";
import {
  historicalActivateEnabled,
  historicalAutoPublishEnabled,
  historicalMonitoringEnabled,
  historicalPublishEnabled,
} from "./switches";
import {
  collectQueuesFromScanRuns,
  enqueueScanCandidates,
  markCityVariantDuplicates,
  parseCandidateQueue,
  queueHasOpenWork,
  restorePreviousScanQueue,
} from "./queue";
import {
  applyUrlConfirmedAvailable,
  cityVariantGroupKey,
  handoffQualityBlockers,
  isAggregatorBoard,
  misparsedSalary,
  qualityDecision,
} from "./quality";
import { payBelowBoard } from "../sourcing/pipeline/discoveryPublishGate";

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

test("the committed master registry is covered by seven daily slices", () => {
  const registry = JSON.parse(readFileSync(join(ROOT, "data/historical-ats/registry.json"), "utf8")) as unknown[];
  assert.equal(registry.length, 24118);
  const seen = new Set<number>();
  for (let day = 0; day < 7; day += 1) {
    for (const index of sliceForDay(registry.map((_, i) => i), day)) seen.add(index);
  }
  assert.equal(seen.size, 24118);
});

test("snapshots from unscanned boards stay in durable storage", () => {
  const previous = [
    { key: "a", ats: "ashby", slug: "one", region: "default", job_id: "1" },
    { key: "b", ats: "ashby", slug: "two", region: "default", job_id: "2" },
  ];
  const today = [{ key: "c", ats: "ashby", slug: "one", region: "default", job_id: "3" }];
  const merged = mergeSnapshots(previous, today, [{ ats: "ashby", slug: "one", region: "default" }]);
  assert.deepEqual(merged.map((row) => row.key).sort(), ["b", "c"]);
});

test("temporary board errors are retried and 404 is not", () => {
  assert.equal(temporaryBoardError("http_429"), true);
  assert.equal(temporaryBoardError("http_404"), false);
});

test("new Deriverge and Tavily boards are deduplicated into the monitoring registry", () => {
  const registry = [{ ats: "greenhouse", slug: "keep", region: "default", company: "Keep" }];
  const deriverge = parseDerivergeDirectory("lever", {
    columns: ["company", "key", "openJobs"],
    rows: [
      ["Keep Lever", "keep-lever", 2],
      ["EU Lever", "eu:prima", 4],
    ],
  });
  const tavily = boardsFromDiscoveryRows([
    { provider: "greenhouse", identifier: "keep", found_url: "https://boards.greenhouse.io/keep" },
    { provider: "greenhouse", identifier: "eonio", found_url: "https://boards.eu.greenhouse.io/eonio", company_name: "Eon" },
    { provider: "ashby", identifier: "eonio", found_url: "https://jobs.ashbyhq.com/eonio" },
    { provider: "workday", identifier: "skip", found_url: "https://example.com" },
  ]);
  const grown = growRegistry({
    registry,
    incoming: [
      ...deriverge.map((board) => ({ ...board, source: "deriverge" as const })),
      ...tavily.map((board) => ({ ...board, source: "tavily" as const })),
      { ats: "greenhouse", slug: "eonio", region: "eu", company: "Eon again", source: "tavily" as const },
    ],
    now: "2026-12-29T00:00:00.000Z",
  });
  assert.deepEqual(
    grown.added.map((board) => `${board.ats}|${board.slug}|${board.region}|${board.source}`).sort(),
    ["ashby|eonio|default|tavily", "greenhouse|eonio|eu|tavily", "lever|keep-lever|default|deriverge", "lever|prima|eu|deriverge"],
  );
  assert.equal(mergeRegistry(registry, grown.added).length, 5);
  const queue = enqueuePriority({ previous: [], added: grown.added, registry: grown.registry });
  assert.equal(queue.length, 4);
  const scan = boardsForScan({
    registry: grown.registry,
    slice: [registry[0]],
    priority: queue,
    retries: [],
  });
  assert.equal(scan[0]?.slug, "keep-lever");
  assert.equal(scan.some((board) => board.slug === "keep"), true);
  const remaining = remainingPriority(queue, [
    { ats: "lever", slug: "keep-lever", region: "default", error: null },
    { ats: "lever", slug: "prima", region: "eu", error: "http_429" },
    { ats: "greenhouse", slug: "eonio", region: "eu", error: "http_404" },
  ]);
  assert.deepEqual(remaining.map((board) => board.slug).sort(), ["eonio", "prima"]);
});

test("live Deriverge rows keep EU Lever identity and open job counts", () => {
  const boards = derivergeBoardsFromDirectory("lever", {
    columns: ["company", "key", "openJobs"],
    rows: [["Prima", "eu:prima", 7]],
  });
  assert.equal(boards[0]?.slug, "prima");
  assert.equal(boards[0]?.region, "eu");
  assert.equal(boards[0]?.open_jobs, 7);
});

test("weekly Deriverge refresh is report-only and runs on Sunday", () => {
  assert.equal(shouldRefreshDeriverge(new Date("2026-12-27T12:00:00Z")), true);
  assert.equal(shouldRefreshDeriverge(new Date("2026-12-29T12:00:00Z")), false);
  const refresh = refreshDeriverge({
    current: [
      { ats: "greenhouse", slug: "new", region: "default", open_jobs: 4 },
      { ats: "greenhouse", slug: "keep", region: "default", open_jobs: 9 },
    ],
    previous: [
      { ats: "greenhouse", slug: "keep", region: "default", open_jobs: 3 },
      { ats: "greenhouse", slug: "gone", region: "default", open_jobs: 1 },
    ],
    registryKeys: new Set(["greenhouse|keep|default"]),
  });
  assert.deepEqual(refresh.added, ["greenhouse|new|default"]);
  assert.deepEqual(refresh.removed, ["greenhouse|gone|default"]);
  assert.equal(refresh.changed[0]?.after, 9);
  assert.deepEqual(refresh.missing_from_registry, ["greenhouse|new|default"]);
  assert.equal(refresh.report_only, true);
  assert.equal(refresh.enabled_added, 0);
});

test("seven-day slice covers a grown registry without overlap", () => {
  const grown = mergeRegistry(
    Array.from({ length: 14 }, (_, index) => ({ ats: "ashby", slug: `base-${index}`, region: "default" })),
    [{ ats: "ashby", slug: "new-board", region: "default" }],
  );
  const seen = new Set<string>();
  for (let day = 0; day < 7; day += 1) {
    for (const board of sliceForDay(grown, day)) {
      const key = `${board.ats}|${board.slug}|${board.region}`;
      assert.equal(seen.has(key), false);
      seen.add(key);
    }
  }
  assert.equal(seen.size, 15);
});

test("handoff skips a board while the production pipeline run is partial", () => {
  assert.equal(shouldSkipHandoffForOpenRun("partial"), true);
  assert.equal(shouldSkipHandoffForOpenRun("success"), false);
});

test("a failed handoff recovers boards left temporarily enabled", () => {
  const recovered = boardsNeedingRecovery(
    [
      { id: "1", enabled: true, approval_notes: "historical monitoring handoff temporary" },
      { id: "2", enabled: true, approval_notes: "historical monitoring lasting activation" },
      { id: "3", enabled: false, approval_notes: "historical monitoring handoff temporary" },
    ],
    "historical monitoring handoff temporary",
  );
  assert.deepEqual(recovered.map((row) => row.id), ["1"]);
});

test("lasting activation needs its own approved board list", () => {
  assert.equal(parseActivationList([{ ats: "ashby", slug: "render", region: "default" }]).length, 1);
  assert.equal(parseActivationList([{ ats: "ashby", slug: "render" }]).length, 0);
});

test("monitoring, publish, and activation stay off until explicitly enabled", () => {
  assert.equal(historicalMonitoringEnabled({}), false);
  assert.equal(historicalMonitoringEnabled({ HISTORICAL_ATS_MONITORING: "0" }), false);
  assert.equal(historicalMonitoringEnabled({ HISTORICAL_ATS_MONITORING: "1" }), true);
  assert.equal(historicalPublishEnabled({}), false);
  assert.equal(historicalPublishEnabled({ HISTORICAL_ATS_PUBLISH: "1" }), true);
  assert.equal(historicalActivateEnabled({}), false);
  assert.equal(historicalActivateEnabled({ HISTORICAL_ATS_ACTIVATE: "1" }), true);
});

test("00:00 start uses the existing Vercel schedule path and not a GitHub Actions schedule", () => {
  const vercel = readFileSync(join(ROOT, "vercel.json"), "utf8");
  assert.equal(vercel.includes("historical-ats-monitoring-0000"), true);
  assert.equal(vercel.includes("/api/cron/dispatch-github/historical"), true);
  assert.equal(vercel.includes("\"schedule\": \"0 0 * * *\""), true);
  assert.equal(vercel.includes("/api/cron/dispatch-github/greenhouse"), true);
  assert.equal(vercel.includes("/api/cron/dispatch-github/discovery"), true);
  assert.equal(vercel.includes("/api/cron/dispatch-github/alerts"), true);
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-monitoring.yml"), "utf8");
  assert.equal(workflow.includes("workflow_dispatch"), true);
  assert.equal(/\bschedule:/.test(workflow), false);
  assert.equal(workflow.includes("gh run download"), true);
  assert.equal(workflow.includes("snapshots.json"), true);
  assert.equal(workflow.includes("registry-additions.json"), true);
  assert.equal(workflow.includes("priority-queue.json"), true);
  assert.equal(workflow.includes("retention-days: 90"), true);
  assert.equal(workflow.includes("unread-boards.json"), true);
  assert.equal(workflow.includes("scan-cursor.json"), true);
  assert.equal(workflow.includes("queue: max"), true);
  assert.equal(workflow.includes("HISTORICAL_ATS_WORKABLE_RESCAN_LIMIT"), true);
  assert.equal(workflow.includes("actions/cache"), false);
  const handoff = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-handoff.yml"), "utf8");
  assert.equal(/\bschedule:/.test(handoff), false);
});

test("scanner keeps the slower Workable queue and does not publish", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  const workable = readFileSync(join(ROOT, "lib/historicalAts/workableQueue.ts"), "utf8");
  assert.equal(workable.includes("concurrency: 1"), true);
  assert.equal(workable.includes("gap_ms: 1200"), true);
  assert.equal(workable.includes("max_retries: 3"), true);
  assert.equal(workable.includes("backoff_ms: [2000, 4000, 8000]"), true);
  assert.equal(source.includes("workableQueueConfig"), true);
  assert.equal(source.includes("runWorkableQueue"), true);
  assert.equal(source.includes("unread-boards.json"), true);
  assert.equal(source.includes("autoPublishEligibleCandidates"), false);
  assert.equal(source.includes("publishSourceNow"), false);
  assert.equal(source.includes("closeMissingJobs"), false);
  assert.equal(source.includes("syncPublishedJobs"), false);
  assert.equal(source.includes("TAVILY_API_KEY"), false);
  assert.equal(source.includes("api.tavily.com"), false);
  assert.equal(source.includes("mergeSnapshots"), true);
  assert.equal(source.includes("temporaryBoardError"), true);
  assert.equal(source.includes("deriverge-snapshot.json"), true);
  assert.equal(source.includes("sourcing_discovery_boards"), true);
  assert.equal(source.includes("loadLiveDeriverge"), true);
  assert.equal(source.includes("growRegistry"), true);
  assert.equal(source.includes("priority-queue.json"), true);
  assert.equal(source.includes("registry-additions.json"), true);
  assert.equal(source.includes("production_activation: false"), true);
  assert.equal(source.includes(".from(\"sourcing_sources\")"), false);
  assert.equal(source.includes("enabled: true"), false);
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
  assert.equal(source.includes("recoverTemporaryHandoffBoards"), true);
  assert.equal(source.includes("activateBoardAfterSuccessfulHandoff"), true);
});

test("activation source does not publish", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-activate.ts"), "utf8");
  assert.equal(source.includes("autoPublishEligibleCandidates"), false);
  assert.equal(source.includes("publish: false"), true);
});

test("automatic publishing stays off until HISTORICAL_ATS_AUTO_PUBLISH is enabled", () => {
  assert.equal(historicalAutoPublishEnabled({}), false);
  assert.equal(historicalAutoPublishEnabled({ HISTORICAL_ATS_AUTO_PUBLISH: "0" }), false);
  assert.equal(historicalAutoPublishEnabled({ HISTORICAL_ATS_AUTO_PUBLISH: "1" }), true);
  assert.equal(historicalPublishEnabled({ HISTORICAL_ATS_AUTO_PUBLISH: "1" }), false);
});

test("scan-selected companies are parsed and handed to the later recheck", () => {
  const selected = selectedCompaniesFromScan({
    boardsForActivation: [
      { ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops", candidate_count: 1 },
      { ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops again" },
    ],
    publishCandidates: [],
  });
  assert.equal(selected.length, 1);
  assert.equal(selected[0]?.slug, "acmeops");
  assert.equal(parseSelectedCompanies([{ ats: "ashby", slug: "render" }]).length, 0);
});

test("auto handoff waits until after 00:30 and does not start while the nightly pipeline is running", () => {
  assert.equal(nightlyPipelineHasStarted(new Date("2026-12-29T23:10:00Z")), false);
  assert.equal(nightlyPipelineHasStarted(new Date("2026-12-29T23:30:00Z")), true);
  const before = autoHandoffReadiness({
    now: new Date("2026-12-29T23:10:00Z"),
    autoPublishEnabled: true,
    scanFinishedAt: "2026-12-29T23:05:00Z",
  });
  assert.equal(before.reason, "before_nightly_pipeline");
  const unfinished = autoHandoffReadiness({
    now: new Date("2026-12-30T02:45:00Z"),
    autoPublishEnabled: true,
    scanInProgress: true,
    scanFinishedAt: null,
  });
  assert.equal(unfinished.deferred, true);
  assert.equal(unfinished.reason, "scan_not_finished");
  const overlap = autoHandoffReadiness({
    now: new Date("2026-12-30T02:45:00Z"),
    autoPublishEnabled: true,
    scanFinishedAt: "2026-12-30T02:10:00Z",
    nightlyInProgress: true,
  });
  assert.equal(overlap.deferred, true);
  assert.equal(overlap.reason, "nightly_pipeline_running");
  const ready = autoHandoffReadiness({
    now: new Date("2026-12-30T02:45:00Z"),
    autoPublishEnabled: true,
    scanFinishedAt: "2026-12-30T02:10:00Z",
  });
  assert.equal(ready.ready, true);
  const previousDayScan = autoHandoffReadiness({
    now: new Date("2026-12-30T02:45:00Z"),
    autoPublishEnabled: true,
    scanFinishedAt: "2026-12-29T21:22:11.075Z",
    queueHasOpenWork: true,
  });
  assert.equal(previousDayScan.ready, true);
  const laterScanSameMorning = autoHandoffReadiness({
    now: new Date("2026-12-30T02:45:00Z"),
    autoPublishEnabled: true,
    scanFinishedAt: "2026-12-30T01:10:00Z",
    queueHasOpenWork: true,
  });
  assert.equal(laterScanSameMorning.ready, true);
});

test("full path from scan evaluation to the existing publishing gate", () => {
  const description = [
    "This is a remote business operations role for a United States team.",
    "You will own operating cadence, KPI reporting, and cross-functional execution.",
    "The salary range is $120,000 - $150,000 USD per year.",
    "We use Salesforce, Notion, and internal workflow automation.",
  ].join(" ").repeat(4);
  const passing = evaluateHistoricalCandidate({
    board: { ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops" },
    host: "boards-api.greenhouse.io",
    jobId: "101",
    payload: {
      id: 101,
      title: "Business Operations Manager",
      absolute_url: "https://boards.greenhouse.io/acmeops/jobs/101",
      location: { name: "Remote, United States" },
      content: `<p>${description}</p>`,
      metadata: [{ name: "Workplace", value: "Remote" }],
    },
    publishedApply: new Set(),
    publishedJobs: [],
  });
  assert.deepEqual(passing.blockers, []);
  const selected = selectedCompaniesFromScan({
    boardsForActivation: [{ ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops", candidate_count: 1 }],
  });
  assert.equal(selected[0]?.company, "Acme Ops");
  const passGate = recheckThroughPublishGate({
    candidate: { ...passing.candidate, source_enabled: true, source_validation_state: "allowed" },
    scoreTotal: passing.scoring.total,
    decision: passing.decision.decision,
    duplicateConfidence: passing.dedupe.confidence,
  });
  assert.equal(passGate.pass, true);

  const failing = evaluateHistoricalCandidate({
    board: { ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops" },
    host: "boards-api.greenhouse.io",
    jobId: "102",
    payload: {
      id: 102,
      title: "Business Operations Manager",
      absolute_url: "https://boards.greenhouse.io/acmeops/jobs/102",
      location: { name: "San Francisco, CA" },
      content: `<p>${description.replace("remote business operations", "onsite business operations").replace("Remote, United States", "San Francisco office")} This role is onsite in the office.</p>`,
      metadata: [{ name: "Workplace", value: "Onsite" }],
    },
    publishedApply: new Set(),
    publishedJobs: [],
  });
  const failGate = recheckThroughPublishGate({
    candidate: { ...failing.candidate, source_enabled: true, source_validation_state: "allowed" },
    scoreTotal: failing.scoring.total,
    decision: failing.decision.decision,
    duplicateConfidence: failing.dedupe.confidence,
  });
  assert.equal(failGate.pass, false);
  assert.equal(failGate.reason.includes("onsite_only") || failing.blockers.includes("onsite_only") || failGate.reasons.length > 0, true);

  const chf = recheckThroughPublishGate({
    candidate: {
      ...passing.candidate,
      salary_currency: "CHF",
      source_enabled: true,
      source_validation_state: "allowed",
    },
    scoreTotal: passing.scoring.total,
    decision: passing.decision.decision,
  });
  assert.equal(chf.pass, false);
  assert.equal(chf.reasons.includes("currency_separate_review"), true);
  for (const currency of ["USD", "GBP", "CAD", "EUR", "AUD"]) {
    const accepted = recheckThroughPublishGate({
      candidate: { ...passing.candidate, salary_currency: currency, source_enabled: true, source_validation_state: "allowed" },
      scoreTotal: passing.scoring.total,
      decision: passing.decision.decision,
    });
    assert.equal(accepted.reasons.includes("currency_separate_review"), false, currency);
  }

  const report = morningReportMarkdown({
    date: "2026-12-30",
    addedCompanies: [{ company: "Acme Ops", ats: "greenhouse", slug: "acmeops", region: "default", score: passing.scoring.total, reason: companyAddedReason(1), title: "Acme Ops" }],
    addedOffers: [{ company: "Acme Ops", ats: "greenhouse", slug: "acmeops", region: "default", score: passing.scoring.total, reason: offerAddedReason(passing.scoring.total), title: passing.candidate.title, jobId: "101" }],
    published: [{ company: "Acme Ops", ats: "greenhouse", score: passing.scoring.total, reason: passGate.reason, title: passing.candidate.title }],
    rejectedCompanies: rejectedCompaniesFromOffers(
      [{ company: "Hold Co", ats: "ashby", slug: "holdco", region: "default", score: failing.scoring.total, reason: failGate.reason, title: failing.candidate.title, jobId: "102" }],
      [{ ats: "greenhouse", slug: "acmeops", region: "default", company: "Acme Ops" }],
    ),
    rejected: [{ company: "Hold Co", ats: "ashby", slug: "holdco", region: "default", score: failing.scoring.total, reason: failGate.reason, title: failing.candidate.title }],
    duplicate: [{ company: "Harvey", ats: "ashby", slug: "harvey", region: "default", score: 90, reason: "city_variant_duplicate:ashby|harvey|default|16b67976", title: "Deal Operations Analyst" }],
    deferred: [{ company: "Assent", ats: "smartrecruiters", slug: "Assent", region: "default", score: 88, reason: "apply_unconfirmed", title: "Deal Desk Specialist" }],
  });
  assert.equal(report.includes("Acme Ops"), true);
  assert.equal(report.includes("greenhouse"), true);
  assert.equal(report.includes(String(passing.scoring.total)), true);
  assert.equal(report.includes(failGate.reason), true);
  assert.equal(report.includes("added_after_scan"), true);
  assert.equal(report.includes("Hold Co"), true);
  assert.equal(report.includes("## Duplicate offers"), true);
  assert.equal(report.includes("## Deferred offers"), true);
  assert.equal(report.includes("city_variant_duplicate:ashby|harvey|default|16b67976"), true);
  assert.equal(report.includes("apply_unconfirmed"), true);
  assert.equal(report.includes("One summary email is also sent"), true);
  assert.equal(report.includes("adjust settings later"), true);
});

test("morning summary is one email with published, rejected, duplicate, and deferred reasons", () => {
  const previousNotify = process.env.ADMIN_NOTIFICATION_EMAIL;
  const previousOwners = process.env.ADMIN_OWNER_EMAILS;
  const previousTests = process.env.ADMIN_TEST_EMAILS;
  process.env.ADMIN_NOTIFICATION_EMAIL = "other@example.com";
  process.env.ADMIN_OWNER_EMAILS = "owner@example.com";
  process.env.ADMIN_TEST_EMAILS = "test@example.com";
  try {
    const recipients = handoffMailRecipients();
    assert.deepEqual(recipients, ["info@careerspal.com", "admin@careerspal.com"]);
    const email = buildHandoffSummaryEmail({
      date: "2026-12-30",
      published: [{ company: "Acme Ops", ats: "greenhouse", score: 100, reason: "passed_existing_qualification_gate", title: "Business Operations Manager" }],
      rejected: [{ company: "Hold Co", ats: "ashby", score: 40, reason: "off_niche_title; salary_missing", title: "Office Coordinator" }],
      duplicate: [{ company: "Harvey", ats: "ashby", score: 90, reason: "city_variant_duplicate:ashby|harvey|default|chi", title: "Deal Operations Analyst" }],
      deferred: [{ company: "Assent", ats: "smartrecruiters", score: 88, reason: "apply_unconfirmed", title: "Deal Desk Specialist" }],
    });
    assert.equal(email.oneEmail, true);
    assert.equal(email.perOfferEmails, 0);
    assert.deepEqual(email.to, ["info@careerspal.com", "admin@careerspal.com"]);
    assert.equal(email.subject.includes("2026-12-30"), true);
    assert.equal(email.text.includes("Business Operations Manager"), true);
    assert.equal(email.text.includes("passed_existing_qualification_gate"), true);
    assert.equal(email.text.includes("Office Coordinator"), true);
    assert.equal(email.text.includes("off_niche_title; salary_missing"), true);
    assert.equal(email.text.includes("city_variant_duplicate:ashby|harvey|default|chi"), true);
    assert.equal(email.text.includes("apply_unconfirmed"), true);
    assert.equal(email.text.includes("Duplicate:"), true);
    assert.equal(email.text.includes("Deferred:"), true);
    assert.equal(email.text.includes("score 100"), true);
    assert.equal(email.text.includes("score 40"), true);
    assert.equal(email.from.includes("careerspal.com"), true);
  } finally {
    if (previousNotify === undefined) delete process.env.ADMIN_NOTIFICATION_EMAIL;
    else process.env.ADMIN_NOTIFICATION_EMAIL = previousNotify;
    if (previousOwners === undefined) delete process.env.ADMIN_OWNER_EMAILS;
    else process.env.ADMIN_OWNER_EMAILS = previousOwners;
    if (previousTests === undefined) delete process.env.ADMIN_TEST_EMAILS;
    else process.env.ADMIN_TEST_EMAILS = previousTests;
  }
});

test("a later handoff slot the same day keeps the sent summary record", () => {
  const firstSend = {
    date: "2026-12-30",
    sent: true,
    recipients: ["info@careerspal.com", "admin@careerspal.com"],
    oneEmail: true,
    perOfferEmails: 0,
  };
  const laterSkip = keepSummaryEmailSentRecord({
    date: "2026-12-30",
    restored: firstSend,
  });
  assert.equal(laterSkip?.sent, true);
  assert.equal(laterSkip?.date, "2026-12-30");
  assert.equal(laterSkip?.reason, "summary_email_already_sent_today");
  const thirdSlot = keepSummaryEmailSentRecord({
    date: "2026-12-30",
    restored: laterSkip,
  });
  assert.equal(thirdSlot?.sent, true);
  assert.equal(keepSummaryEmailSentRecord({ date: "2026-12-30", restored: { date: "2026-12-30", sent: false } }), null);
  const source = readFileSync(join(ROOT, "scripts/historical-ats-auto-handoff.ts"), "utf8");
  assert.equal(source.includes("keepSummaryEmailSentRecord"), true);
  assert.equal(source.includes("sent: false, skipped: true, reason: \"summary_email_already_sent_today\""), false);
});

test("a later slot rechecks newly published offers without closing them", () => {
  const earlier = {
    identity: "greenhouse|acmeops|default|101",
    date: "2026-12-30",
    publishedAt: "2026-12-30T02:50:00.000Z",
    publishedJobId: "job-101",
    applyUrl: "https://boards.greenhouse.io/acmeops/jobs/101",
    company: "Acme Ops",
    ats: "greenhouse",
    slug: "acmeops",
    region: "default",
    jobId: "101",
    title: "Business Operations Manager",
    score: 100,
  };
  const sameRun = { ...earlier, identity: "greenhouse|acmeops|default|102", publishedAt: "2026-12-30T03:50:00.000Z", publishedJobId: "job-102", jobId: "102" };
  const later = offersPublishedEarlierToday({
    records: mergePublishedToday([earlier], [sameRun]),
    date: "2026-12-30",
    runStartedAt: "2026-12-30T03:45:00.000Z",
  });
  assert.equal(later.length, 1);
  assert.equal(later[0]?.publishedJobId, "job-101");
  assert.equal(
    publishedOfferStillCurrent({
      job: { id: "job-101", status: "published", apply_url: earlier.applyUrl },
      probe: { dead: false, reason: "ok" },
    }).current,
    true,
  );
  assert.equal(
    publishedOfferStillCurrent({
      job: { id: "job-101", status: "published", apply_url: earlier.applyUrl },
      probe: { dead: true, reason: "status 404" },
    }).reason,
    "apply_dead:status 404",
  );
  assert.equal(publishedOfferStillCurrent({ job: null, probe: null }).reason, "job_missing");
  const source = readFileSync(join(ROOT, "scripts/historical-ats-auto-handoff.ts"), "utf8");
  assert.equal(source.includes("runLaterCurrentCheck"), true);
  assert.equal(source.includes("probeApplyUrl"), true);
  assert.equal(source.includes("closeMissingJobs"), false);
  assert.equal(source.includes("syncPublishedJobs"), false);
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-auto-handoff.yml"), "utf8");
  assert.equal(workflow.includes("published-today.json"), true);
  assert.equal(workflow.includes("current-check.json"), true);
  const vercel = readFileSync(join(ROOT, "vercel.json"), "utf8");
  assert.equal(vercel.includes("historical-ats-auto-handoff-0645"), true);
});

test("duplicate identities are not published twice", () => {
  const identity = { ats: "greenhouse", slug: "acmeops", region: "default", jobId: "101" };
  const ledger = mergeLedger([], [{ identity: "greenhouse|acmeops|default|101", status: "published", reason: "passed", at: "2026-12-30T03:00:00Z" }]);
  assert.equal(alreadyPublished(identity, ledger), true);
  const kept = mergeLedger(ledger, [{ identity: "greenhouse|acmeops|default|101", status: "rejected", reason: "already_published", at: "2026-12-30T04:00:00Z" }]);
  assert.equal(kept[0]?.status, "published");
});

test("automatic handoff is separate, uses the existing gate, and does not share the nightly queue", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-auto-handoff.ts"), "utf8");
  assert.equal(source.includes("evaluateCandidates"), true);
  assert.equal(source.includes("autoPublishEligibleCandidates"), true);
  assert.equal(source.includes("candidateIds: publishIds"), true);
  assert.equal(source.includes("closeMissingJobs"), false);
  assert.equal(source.includes("syncPublishedJobs"), false);
  assert.equal(source.includes("activateBoardAfterSuccessfulHandoff"), true);
  assert.equal(source.includes("lasting_activation: false"), true);
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-auto-handoff.yml"), "utf8");
  assert.equal(workflow.includes("group: careerspal-historical-ats-auto-handoff"), true);
  assert.equal(workflow.includes("group: careerspal-nightly-sourcing"), false);
  assert.equal(/\bschedule:/.test(workflow), false);
  assert.equal(workflow.includes("HISTORICAL_ATS_AUTO_PUBLISH"), true);
  assert.equal(workflow.includes("morning-report.md"), true);
  assert.equal(workflow.includes("morning-report.json"), true);
  assert.equal(workflow.includes("historical-ats-auto-handoff"), true);
  assert.equal(workflow.toLowerCase().includes("email"), true);
  assert.equal(source.includes("morning-report.md"), true);
  assert.equal(source.includes("sendOneMorningSummaryEmail"), true);
  assert.equal(source.includes("perOfferEmails: 0"), true);
  assert.equal(source.includes("new Resend"), false);
  const mail = readFileSync(join(ROOT, "lib/historicalAts/handoffMail.ts"), "utf8");
  assert.equal(mail.includes("adminNotifyEmails"), false);
  assert.equal(mail.includes("info@careerspal.com"), true);
  assert.equal(mail.includes("admin@careerspal.com"), true);
  assert.equal(mail.includes("getResendFrom"), true);
  assert.equal(mail.includes("resend.emails.send"), true);
  assert.equal(mail.includes("oneEmail: true"), true);
  const mailRoute = readFileSync(join(ROOT, "app/api/cron/historical-ats-handoff-mail/route.ts"), "utf8");
  assert.equal(mailRoute.includes("cronRequestAuthorized"), true);
  assert.equal(mailRoute.includes("sendHandoffSummaryEmail"), true);
  const greenhouse = readFileSync(join(ROOT, "../.github/workflows/careerspal-greenhouse-daily.yml"), "utf8");
  const discovery = readFileSync(join(ROOT, "../.github/workflows/careerspal-discovery-daily.yml"), "utf8");
  const alerts = readFileSync(join(ROOT, "../.github/workflows/careerspal-alerts-daily.yml"), "utf8");
  assert.equal(greenhouse.includes("historical-ats-auto-handoff"), false);
  assert.equal(discovery.includes("historical-ats-auto-handoff"), false);
  assert.equal(alerts.includes("historical-ats-auto-handoff"), false);
  const vercel = readFileSync(join(ROOT, "vercel.json"), "utf8");
  assert.equal(vercel.includes("historical-ats-auto-handoff-0345"), true);
  assert.equal(vercel.includes("historical-ats-auto-handoff-0645"), true);
  assert.equal(vercel.includes("/api/cron/dispatch-github/historical-auto-handoff"), true);
  assert.equal(vercel.includes("sourcing-greenhouse-0030"), true);
  const scanner = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(scanner.includes("autoPublishEligibleCandidates"), false);
});

test("a new scan keeps unprocessed candidates from earlier scans", () => {
  const previous = enqueueScanCandidates({
    previous: [],
    incoming: [
      {
        ats: "greenhouse",
        slug: "givecampus",
        region: "default",
        job_id: "4485038009",
        company: "GiveCampus",
        title: "Business Operations Lead",
        apply_live: "ok",
      },
    ],
    scanRunId: "52608722923",
    scanFinishedAt: "2026-12-29T21:22:11.075Z",
    now: "2026-12-29T21:22:11.075Z",
  });
  assert.equal(previous[0]?.state, "waiting");
  const nextScan = enqueueScanCandidates({
    previous,
    incoming: [
      {
        ats: "ashby",
        slug: "notion",
        region: "default",
        job_id: "new-1",
        company: "Notion",
        title: "Business Operations & Strategy",
        apply_live: "ok",
      },
    ],
    scanRunId: "later-scan",
    scanFinishedAt: "2026-12-30T01:10:00.000Z",
    now: "2026-12-30T01:10:00.000Z",
  });
  assert.equal(nextScan.length, 2);
  assert.equal(nextScan.some((row) => row.jobId === "4485038009" && row.state === "waiting"), true);
  assert.equal(nextScan.some((row) => row.jobId === "new-1" && row.state === "waiting"), true);
  assert.equal(queueHasOpenWork(nextScan), true);
  const restored = collectQueuesFromScanRuns([
    { scanRunId: "52608722923", publishCandidates: previous, scanFinishedAt: "2026-12-29T21:22:11.075Z" },
    { scanRunId: "later-scan", publishCandidates: [{ ats: "ashby", slug: "notion", region: "default", job_id: "new-1", company: "Notion", title: "Business Operations & Strategy" }] },
  ]);
  assert.equal(restored.some((row) => row.jobId === "4485038009"), true);
  const workflow = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-auto-handoff.yml"), "utf8");
  assert.equal(workflow.includes("historical-ats-scan-history"), true);
  assert.equal(workflow.includes("candidate-queue.json"), true);
  const monitoring = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-monitoring.yml"), "utf8");
  assert.equal(monitoring.includes("candidate-queue.json"), true);
  const scanner = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(scanner.includes("enqueueScanCandidates"), true);
  assert.equal(scanner.includes("restorePreviousScanQueue"), true);
  assert.equal(scanner.includes("candidate-queue.json"), true);
  assert.equal(scanner.includes("HISTORICAL_ATS_PREV_PUBLISH_CANDIDATES"), true);
  assert.equal(monitoring.includes("publish-candidates.json"), true);
});

const RUN_52608722923_CANDIDATES = [
  { ats: "greenhouse", slug: "datsolutions", region: "default", job_id: "6299582004", company: "DAT", title: "Senior Billing Operations & Systems Analyst", apply_live: "ok" },
  { ats: "greenhouse", slug: "datsolutions", region: "default", job_id: "5997109004", company: "DAT", title: "Senior Business Operations Associate", apply_live: "ok" },
  { ats: "ashby", slug: "atticus", region: "default", job_id: "37661fa1-aef8-4cb3-854d-7bc5e8e7fc3d", company: "Atticus", title: "Business Operations Lead", apply_live: "ok" },
  { ats: "ashby", slug: "CARIAN", region: "default", job_id: "ca044758-07b5-4164-8648-199cc5524950", company: "CARIAN", title: "Lead AI & Automation Engineer", apply_live: "ok" },
  { ats: "ashby", slug: "harvey", region: "default", job_id: "16b67976-02a3-4179-9eca-afc86c551b8a", company: "Harvey", title: "Deal Operations Analyst", location: "Chicago", apply_live: "ok" },
  { ats: "ashby", slug: "harvey", region: "default", job_id: "41e581a5-b5ee-47cb-94e5-6224f1559e4d", company: "Harvey", title: "Deal Operations Analyst", location: "Dallas", apply_live: "ok" },
  { ats: "ashby", slug: "harvey", region: "default", job_id: "543f6981-bd10-4a81-9b5b-7be2582dbf59", company: "Harvey", title: "Deal Operations Analyst", location: "New York", apply_live: "ok" },
  { ats: "ashby", slug: "harvey", region: "default", job_id: "2ccccf84-18e7-427b-a9d2-78752ffd0afd", company: "Harvey", title: "Deal Operations Analyst", location: "San Francisco", apply_live: "ok" },
  { ats: "ashby", slug: "Linear", region: "default", job_id: "1aa6f672-5917-49aa-b015-70ebff901923", company: "Linear", title: "Deal Desk", apply_live: "ok" },
  { ats: "ashby", slug: "notion", region: "default", job_id: "0d000633-4a69-4dae-ab5f-da19b5ab8cc0", company: "Notion", title: "Business Operations & Strategy", apply_live: "ok" },
  { ats: "ashby", slug: "notion", region: "default", job_id: "30a5c739-185f-4a55-8a63-85974d687444", company: "Notion", title: "Business Systems Engineer", apply_live: "ok" },
  { ats: "ashby", slug: "notion", region: "default", job_id: "a8143379-6693-4046-b8cf-1528178d0f0f", company: "Notion", title: "CX Systems & Automation Lead", apply_live: "ok" },
  { ats: "ashby", slug: "notion", region: "default", job_id: "c95e9307-edfd-4c4d-8020-1b6eef7c1e26", company: "Notion", title: "GTM Engineer, Marketing Systems", apply_live: "ok" },
  { ats: "ashby", slug: "persona", region: "default", job_id: "3394c9a4-9b9f-45f9-a56d-9a4c8619c7f7", company: "Persona", title: "Customer Operations Manager", apply_live: "ok" },
  { ats: "ashby", slug: "persona", region: "default", job_id: "2ae91b4a-797d-446c-8179-c22780aff75e", company: "Persona", title: "GTM Systems & Operations Manager", apply_live: "ok" },
  { ats: "ashby", slug: "stedi", region: "default", job_id: "2ca264f0-12ba-486f-bafa-39ca0f5fd210", company: "Stedi", title: "Payer Strategy & Operations", apply_live: "ok" },
  { ats: "greenhouse", slug: "comfrt", region: "default", job_id: "4545965009", company: "Comfrt", title: "Director of Product Operations", apply_live: "ok" },
  { ats: "greenhouse", slug: "figure", region: "default", job_id: "8919499002", company: "Figure Lending", title: "Lead Analyst, Business Operations & Strategy", apply_live: "ok" },
  { ats: "greenhouse", slug: "flex", region: "default", job_id: "4757109005", company: "Flex", title: "Director, Strategy & Operations", apply_live: "ok" },
  { ats: "greenhouse", slug: "flex", region: "default", job_id: "4757757005", company: "Flex", title: "Senior Director, Strategy & Operations", apply_live: "ok" },
  { ats: "greenhouse", slug: "givecampus", region: "default", job_id: "4485038009", company: "GiveCampus", title: "Business Operations Lead", apply_live: "ok" },
  { ats: "greenhouse", slug: "intercom", region: "default", job_id: "8469537", company: "Fin", title: "Deal Desk Manager", apply_live: "ok" },
  { ats: "greenhouse", slug: "intercom", region: "default", job_id: "8196135", company: "Fin", title: "Senior Sales Operations Manager", apply_live: "ok" },
  { ats: "greenhouse", slug: "reddit", region: "default", job_id: "8417622", company: "Reddit", title: "Senior Manager, Revenue Strategy & Operations", apply_live: "ok" },
  { ats: "greenhouse", slug: "taskrabbit", region: "default", job_id: "8367599", company: "Taskrabbit", title: "Customer Operations Program Lead", apply_live: "ok" },
  { ats: "greenhouse", slug: "yubico", region: "default", job_id: "4517129009", company: "Yubico Inc.", title: "Sr. Business Operations Analyst (Supply Chain)", apply_live: "ok" },
  { ats: "lever", slug: "analyticpartners", region: "default", job_id: "99c6714c-e5a9-4ee1-a0d2-e1e28f5ec831", company: "Analytic Partners", title: "Human Resources Operations Manager", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "928e917b-de7d-4b99-b76c-477019008016", company: "Jobgether", title: "Business Systems Analyst III", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "771529c9-24ee-46cf-9b95-f2f3161d00bd", company: "Jobgether", title: "Design Operations Manager", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "32a9e9bc-5417-4200-bc3c-6dbc5c851031", company: "Jobgether", title: "F-35 Senior Systems Analyst | Active Secret clearance", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "8efd1b01-0195-4d0a-9f7f-7d286e0e12c9", company: "Jobgether", title: "Lead Sales Operations Specialist", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "e175c613-74ae-4928-865f-3bd4cad2449a", company: "Jobgether", title: "Operations Manager - Core Ops | EMEA", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "9474f3a5-16cb-453b-bc3f-9706579f0591", company: "Jobgether", title: "Revenue Operations & Customer Intelligence Lead", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "6d9b1903-9774-4aca-a363-8a0d1949d71a", company: "Jobgether", title: "Senior Automation Engineer, IT", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "ca45bd16-8f73-4ed4-8150-2db077a4803b", company: "Jobgether", title: "Senior Director - Sales Operations", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "abf366b9-d33a-48bf-a983-cbab11976e1a", company: "Jobgether", title: "Senior Director, Customer Operations", apply_live: "ok" },
  { ats: "lever", slug: "jobgether", region: "default", job_id: "36086a84-8072-461c-ab9c-9700bf813443", company: "Jobgether", title: "Senior Program Manager, Marketing Operations", apply_live: "ok" },
  { ats: "lever", slug: "sportalliance", region: "default", job_id: "20024ac1-5d95-4212-a617-79ccf6769b7f", company: "sportalliance", title: "Marketing Technology & Automation Manager (m/f/d)", apply_live: "ok" },
  { ats: "lever", slug: "prima", region: "eu", job_id: "af55447d-bed8-4693-8971-b1880546615c", company: "Prima", title: "Chief of Staff - Spain", apply_live: "ok" },
  { ats: "smartrecruiters", slug: "Assent", region: "default", job_id: "744000166965009", company: "Assent", title: "Deal Desk Specialist", apply_live: "temporary 403" },
  { ats: "smartrecruiters", slug: "Assent", region: "default", job_id: "744000166951471", company: "Assent", title: "Deal Desk Coordinator", apply_live: "temporary 403" },
  { ats: "workable", slug: "consigli-construction-1", region: "default", job_id: "38D95B53F3", company: "Consigli Construction", title: "Regional Operations Manager NY/NJ", apply_live: "ok" },
];

test("a missing previous queue seeds today's 42 candidates from publish-candidates.json", () => {
  assert.equal(RUN_52608722923_CANDIDATES.length, 42);
  const seeded = restorePreviousScanQueue({
    previousQueue: [],
    previousHandoffQueue: [],
    previousPublishCandidates: RUN_52608722923_CANDIDATES,
    scanRunId: "52608722923",
    scanFinishedAt: "2026-12-29T21:22:11.075Z",
    now: "2026-12-29T21:22:11.075Z",
  });
  assert.equal(seeded.length, 42);
  assert.equal(seeded.filter((row) => row.jobId === "4485038009").length, 1);
  assert.equal(seeded.filter((row) => row.state === "waiting_recheck").length, 2);
  assert.equal(seeded.filter((row) => row.company === "Harvey" && row.state === "duplicate").length, 3);
  const nextScan = enqueueScanCandidates({
    previous: seeded,
    incoming: [
      {
        ats: "ashby",
        slug: "notion",
        region: "default",
        job_id: "new-1",
        company: "Notion",
        title: "Revenue Operations Manager",
        apply_live: "ok",
      },
    ],
    scanRunId: "later-scan",
    scanFinishedAt: "2026-12-30T01:10:00.000Z",
    now: "2026-12-30T01:10:00.000Z",
  });
  for (const candidate of RUN_52608722923_CANDIDATES) {
    assert.equal(
      nextScan.some((row) => row.jobId === candidate.job_id && row.slug.toLowerCase() === candidate.slug.toLowerCase()),
      true,
      candidate.job_id,
    );
  }
  assert.equal(nextScan.some((row) => row.jobId === "new-1" && row.state === "waiting"), true);
  const rebuilt = collectQueuesFromScanRuns([
    {
      scanRunId: "52608722923",
      scanFinishedAt: "2026-12-29T21:22:11.075Z",
      queue: [],
      publishCandidates: RUN_52608722923_CANDIDATES,
    },
    {
      scanRunId: "later-scan",
      scanFinishedAt: "2026-12-30T01:10:00.000Z",
      queue: [],
      publishCandidates: [{ ats: "ashby", slug: "notion", region: "default", job_id: "new-1", company: "Notion", title: "Business Operations & Strategy" }],
    },
  ]);
  assert.equal(RUN_52608722923_CANDIDATES.every((candidate) => rebuilt.some((row) => row.jobId === candidate.job_id)), true);
  const report = morningReportMarkdown({
    date: "2026-12-30",
    published: [],
    rejected: [],
    duplicate: duplicateOffersFromQueue(seeded),
    deferred: deferredOffersFromQueue(seeded),
  });
  assert.equal(duplicateOffersFromQueue(seeded).length, 3);
  assert.equal(deferredOffersFromQueue(seeded).filter((row) => row.reason === "apply_unconfirmed").length, 2);
  assert.equal(report.includes("## Duplicate offers"), true);
  assert.equal(report.includes("## Deferred offers"), true);
  assert.equal(report.includes("apply_unconfirmed"), true);
});

test("queue states include waiting, published, rejected, duplicate, and waiting_recheck", () => {
  const rows = parseCandidateQueue([
    { ats: "ashby", slug: "harvey", region: "default", job_id: "1", state: "waiting", reason: "waiting_for_handoff" },
    { ats: "ashby", slug: "harvey", region: "default", job_id: "2", state: "published", reason: "passed" },
    { ats: "ashby", slug: "harvey", region: "default", job_id: "3", state: "rejected", reason: "off_niche_duties" },
    { ats: "ashby", slug: "harvey", region: "default", job_id: "4", state: "duplicate", reason: "city_variant_duplicate" },
    { ats: "smartrecruiters", slug: "Assent", region: "default", job_id: "5", state: "waiting_recheck", reason: "apply_unconfirmed" },
  ]);
  assert.deepEqual(rows.map((row) => row.state).sort(), ["duplicate", "published", "rejected", "waiting", "waiting_recheck"]);
});

test("handoff does not republish an identity already marked published", () => {
  const identity = { ats: "greenhouse", slug: "acmeops", region: "default", jobId: "101" };
  const ledger = mergeLedger([], [{ identity: "greenhouse|acmeops|default|101", status: "published", reason: "passed", at: "2026-12-30T03:00:00Z" }]);
  assert.equal(alreadyPublished(identity, ledger), true);
});

test("Jobgether is not published without a confirmed original employer and a direct Apply URL", () => {
  assert.equal(isAggregatorBoard({ ats: "lever", slug: "jobgether", company: "Jobgether" }), true);
  const reasons = handoffQualityBlockers({
    ats: "lever",
    slug: "jobgether",
    company: "Jobgether",
    title: "Senior Director, Customer Operations",
    description: "This role is listed on behalf of a partner company. Customer operations leadership for a remote team.",
    applyUrl: "https://jobs.lever.co/jobgether/abf366b9-d33a-48bf-a983-cbab11976e1a/apply",
    salaryMin: 201450,
    salaryMax: 322000,
    salaryCurrency: "USD",
    salaryPeriod: "year",
  });
  assert.equal(reasons.includes("aggregator_original_employer_unconfirmed"), true);
  assert.equal(reasons.includes("aggregator_direct_apply_missing"), true);
});

test("HR Operations and off-niche duties are rejected from the posting, not only the title", () => {
  const hr = qualityDecision({
    company: "Analytic Partners",
    slug: "analyticpartners",
    title: "Human Resources Operations Manager",
    department: "Human Resources",
    description: "Administer HRIS, run onboarding and offboarding, produce HR reporting, and provide daily HR support.",
    applyUrl: "https://jobs.lever.co/analyticpartners/99c6714c-e5a9-4ee1-a0d2-e1e28f5ec831/apply",
    salaryMin: 106300,
    salaryMax: 130000,
    salaryCurrency: "USD",
    salaryPeriod: "year",
  });
  assert.equal(hr.pass, false);
  assert.equal(hr.reasons.includes("hr_operations_duties"), true);
  const f35 = qualityDecision({
    company: "Jobgether",
    slug: "jobgether",
    title: "F-35 Senior Systems Analyst | Active Secret clearance",
    description: "Requirements discovery for the F-35 Lightning II defense program. Active Secret clearance. Department Security & IT.",
    applyUrl: "https://jobs.lever.co/jobgether/32a9e9bc-5417-4200-bc3c-6dbc5c851031/apply",
    salaryMin: 126589,
    salaryMax: 149500,
    salaryCurrency: "USD",
    salaryPeriod: "year",
  });
  assert.equal(f35.pass, false);
  assert.equal(f35.reasons.includes("off_niche_duties") || f35.reasons.includes("aggregator_original_employer_unconfirmed"), true);
  const carian = qualityDecision({
    company: "CARIAN",
    slug: "CARIAN",
    title: "Lead AI & Automation Engineer",
    description: "Design and operate AI applications, agents, and enterprise automation for internal corporate operations across Finance, HR, Talent Acquisition, and Marketing. Integrations with ERP, HRIS, and Microsoft 365. Workflow automation and internal tools.",
    applyUrl: "https://jobs.ashbyhq.com/CARIAN/ca044758-07b5-4164-8648-199cc5524950/application",
    salaryMin: 115000,
    salaryMax: 150000,
    salaryCurrency: "USD",
    salaryPeriod: "year",
  });
  assert.equal(carian.reasons.includes("hr_operations_duties"), false);
  assert.equal(carian.reasons.includes("off_niche_duties"), false);
});

test("Harvey city variants of the same role are duplicates and different roles stay", () => {
  const description = "Own deal operations, quoting workflow, and commercial process for Harvey customers.";
  const variants = markCityVariantDuplicates(
    parseCandidateQueue([
      { ats: "ashby", slug: "harvey", region: "default", job_id: "16b67976-02a3-4179-9eca-afc86c551b8a", company: "Harvey", title: "Deal Operations Analyst", location: "Chicago", description, salary_min: 108300, salary_max: 148950, salary_currency: "USD", state: "waiting" },
      { ats: "ashby", slug: "harvey", region: "default", job_id: "41e581a5-b5ee-47cb-94e5-6224f1559e4d", company: "Harvey", title: "Deal Operations Analyst", location: "Dallas", description, salary_min: 108300, salary_max: 148950, salary_currency: "USD", state: "waiting" },
      { ats: "ashby", slug: "harvey", region: "default", job_id: "543f6981-bd10-4a81-9b5b-7be2582dbf59", company: "Harvey", title: "Deal Operations Analyst", location: "New York", description, salary_min: 108300, salary_max: 148950, salary_currency: "USD", state: "waiting" },
      { ats: "ashby", slug: "harvey", region: "default", job_id: "2ccccf84-18e7-427b-a9d2-78752ffd0afd", company: "Harvey", title: "Deal Operations Analyst", location: "San Francisco", description, salary_min: 108300, salary_max: 148950, salary_currency: "USD", state: "waiting" },
      { ats: "ashby", slug: "harvey", region: "default", job_id: "other-role", company: "Harvey", title: "Revenue Operations Manager", location: "New York", description: "Own revenue operations forecasting, Salesforce pipeline, and quota planning.", salary_min: 150000, salary_max: 180000, salary_currency: "USD", state: "waiting" },
    ]),
  );
  const dealOps = variants.filter((row) => row.title === "Deal Operations Analyst");
  assert.equal(dealOps.filter((row) => row.state === "waiting").length, 1);
  assert.equal(dealOps.filter((row) => row.state === "duplicate").length, 3);
  assert.equal(variants.find((row) => row.jobId === "other-role")?.state, "waiting");
  assert.equal(
    cityVariantGroupKey({ company: "Harvey", title: "Deal Operations Analyst", description }),
    cityVariantGroupKey({ company: "Harvey", title: "Deal Operations Analyst", description }),
  );
});

test("apply 403 stays in recheck and is not treated as a confirmed live URL", () => {
  assert.equal(applyUrlConfirmedAvailable({ ok: true, dead: false, reason: "temporary 403" }), false);
  assert.equal(applyUrlConfirmedAvailable({ ok: true, dead: false, reason: "ok" }), true);
  const decision = qualityDecision({
    company: "Assent",
    slug: "Assent",
    title: "Deal Desk Specialist",
    description: "Own deal desk workflow, quoting, and commercial operations for the revenue team.",
    applyUrl: "https://jobs.smartrecruiters.com/Assent/744000166965009-deal-desk-specialist?oga=true",
    salaryMin: 70000,
    salaryMax: 75000,
    salaryCurrency: "CAD",
    salaryPeriod: "year",
    applyProbe: { ok: true, dead: false, reason: "temporary 403" },
  });
  assert.equal(decision.pass, false);
  assert.equal(decision.recheck, true);
  const queued = enqueueScanCandidates({
    previous: [],
    incoming: [{ ats: "smartrecruiters", slug: "Assent", region: "default", job_id: "744000166965009", company: "Assent", title: "Deal Desk Specialist", apply_live: "temporary 403" }],
  });
  assert.equal(queued[0]?.state, "waiting_recheck");
});

test("a misparsed salary is rejected and is not rewritten by estimate", () => {
  assert.equal(misparsedSalary({ salaryMin: 180000, salaryMax: 2250000, salaryPeriod: "year", salaryTextRaw: "Total cash compensation for this position is $180,000–$225,0000 annually" }), true);
  const gate = recheckThroughPublishGate({
    candidate: {
      title: "Business Operations Lead",
      company_name: "GiveCampus",
      apply_url: "https://job-boards.greenhouse.io/givecampus/jobs/4485038009",
      description_clean: "Own business operations cadence, KPI reporting, and cross-functional execution. ".repeat(8),
      salary_present: true,
      salary_amount_min: 180000,
      salary_amount_max: 2250000,
      salary_currency: "USD",
      salary_period: "year",
      salary_text_raw: "Total cash compensation for this position is $180,000–$225,0000 annually",
      source_enabled: true,
      source_validation_state: "allowed",
    },
    scoreTotal: 97,
    decision: "auto_publish_candidate",
  });
  assert.equal(gate.pass, false);
  assert.equal(gate.reasons.includes("implausible_salary"), true);
  assert.equal(gate.reasons.includes("salary_below_board"), false);
});

test("USD GBP CAD EUR and AUD stay accepted and the USD 60000 floor is not applied to other currencies", () => {
  assert.equal(payBelowBoard({ salary_amount_min: 50000, salary_amount_max: 55000, salary_period: "year", salary_currency: "CAD" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 55000, salary_amount_max: 65000, salary_period: "year", salary_currency: "EUR" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 50000, salary_amount_max: 55000, salary_period: "year", salary_currency: "GBP" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 50000, salary_amount_max: 55000, salary_period: "year", salary_currency: "AUD" }), false);
  assert.equal(payBelowBoard({ salary_amount_min: 50000, salary_amount_max: 55000, salary_period: "year", salary_currency: "USD" }), true);
  for (const currency of ["USD", "GBP", "CAD", "EUR", "AUD"]) {
    const reasons = handoffQualityBlockers({
      title: "Deal Desk Coordinator",
      company: "Assent",
      salaryMin: 50000,
      salaryMax: 55000,
      salaryCurrency: currency,
      salaryPeriod: "year",
      applyUrl: "https://jobs.smartrecruiters.com/Assent/1",
    });
    assert.equal(reasons.includes("currency_separate_review"), false, currency);
    if (currency !== "USD") assert.equal(reasons.includes("salary_below_board"), false, currency);
  }
});
