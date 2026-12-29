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
import { historicalActivateEnabled, historicalMonitoringEnabled, historicalPublishEnabled } from "./switches";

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
  assert.equal(workflow.includes("actions/cache"), false);
  const handoff = readFileSync(join(ROOT, "../.github/workflows/careerspal-historical-ats-handoff.yml"), "utf8");
  assert.equal(/\bschedule:/.test(handoff), false);
});

test("scanner keeps the slower Workable queue and does not publish", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-scan.ts"), "utf8");
  assert.equal(source.includes("concurrency: 1"), true);
  assert.equal(source.includes("gap_ms: 1200"), true);
  assert.equal(source.includes("max_retries: 3"), true);
  assert.equal(source.includes("backoff_ms: [2000, 4000, 8000]"), true);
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
  assert.equal(source.includes("lasting_activation: false"), true);
});

test("activation source does not publish", () => {
  const source = readFileSync(join(ROOT, "scripts/historical-ats-activate.ts"), "utf8");
  assert.equal(source.includes("autoPublishEligibleCandidates"), false);
  assert.equal(source.includes("publish: false"), true);
});
