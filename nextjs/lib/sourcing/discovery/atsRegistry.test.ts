import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import type { DiscoveryReview } from "./review";
import {
  BASELINE_FILES,
  apiUrlFor,
  buildBaseline,
  eachPage,
  loadExternalDirectories,
  mergeImport,
  normalizeBoardSlug,
  noteSighting,
  openRun,
  parseDerivergeDirectory,
  planIncrementalDiscovery,
  probeOutcome,
  registryKey,
  rememberNewKey,
  renderDeltaCsv,
  rowFromCheck,
  rowFromImport,
  selectDeltaRows,
  summarizeRegistry,
  type DirectoryBoard,
  type RegistryRow,
} from "./atsRegistry";

const NOW = "2026-12-17T16:00:00.000Z";

function board(patch: Partial<DirectoryBoard> = {}): DirectoryBoard {
  return {
    companyName: "New Ops",
    atsProvider: "workable",
    boardSlug: "new-ops",
    apiUrl: apiUrlFor("workable", "new-ops"),
    boardUrl: "https://apply.workable.com/new-ops/",
    openJobsSnapshot: 12,
    snapshotDate: "2026-12-13",
    sourceUrl: "https://example.test/workable.json",
    ...patch,
  };
}

function review(patch: Partial<DiscoveryReview> = {}): DiscoveryReview {
  return {
    companyName: "New Ops",
    website: "https://apply.workable.com/new-ops/",
    atsProvider: "workable",
    atsIdentifier: "new-ops",
    boardUrl: "https://apply.workable.com/new-ops/",
    openJobCount: 4,
    qualifyingJobCount: 0,
    qualifyingTitles: [],
    qualifyingJobs: [],
    sampledNicheJobs: 0,
    unsampledNicheJobs: 0,
    rejectionCounts: { off_niche_title: 4 },
    qualifyingApplyUrls: [],
    decision: "rejected",
    reason: "no_qualifying_jobs",
    enabled: false,
    ...patch,
  };
}

test("slug normalization keeps hyphens and folds case and encoding", () => {
  assert.equal(normalizeBoardSlug("  Mecka.AI "), "mecka.ai");
  assert.equal(normalizeBoardSlug("Par%20Technology"), "par technology");
  assert.equal(registryKey("Greenhouse", "FlexentialCorp"), "greenhouse:flexentialcorp");
});

test("an import is stored unchecked, including a prior inaccessible export", () => {
  const imported = rowFromImport(
    {
      company_name: "Abricare, Inc.",
      board_slug: "AbricareInc",
      last_crawled: "2026-08-01",
      api_url: "https://boards-api.greenhouse.io/v1/boards/abricareinc/jobs?content=true",
      check_status_2026_12_10: "NOT_TESTED_THIS_RUN",
    },
    NOW,
    "greenhouse",
  );
  assert.ok(imported);
  assert.equal(imported?.discoveryStatus, "imported");
  assert.equal(imported?.lastCheckedAt, null);
  assert.equal(imported?.relevantJobsCount, null);
  assert.equal(imported?.qualifiedJobsCount, null);
  assert.equal(imported?.firstSeenAt, "2026-08-01T00:00:00.000Z");

  const failed = rowFromImport(
    { company_name: "Hidden", board_slug: "hidden", check_status_2026_12_10: "API_INACCESSIBLE_FROM_CHATGPT" },
    NOW,
    "ashby",
  );
  assert.equal(failed?.discoveryStatus, "api_error");
  assert.equal(failed?.lastCheckedAt, null);
});

test("repeating an import does not mark a checked row unchecked or checked again", () => {
  const incoming = rowFromImport({ company_name: "Kept", ats: "lever", board_slug: "kept", snapshot_date: "2026-12-13" }, NOW);
  assert.ok(incoming);
  const checked: RegistryRow = {
    ...incoming!,
    discoveryStatus: "checked",
    lastCheckedAt: "2026-12-01T00:00:00.000Z",
    qualificationStatus: "rejected",
    relevantJobsCount: 0,
    qualifiedJobsCount: 0,
    decision: "rejected",
    qualifyingJobs: 0,
  };
  const later = rowFromImport({ company_name: "Kept", ats: "lever", board_slug: "kept", snapshot_date: "2026-12-20" }, NOW);
  const merged = mergeImport(checked, later!);
  assert.equal(merged?.discoveryStatus, "checked");
  assert.equal(merged?.lastCheckedAt, "2026-12-01T00:00:00.000Z");
  assert.equal(merged?.qualificationStatus, "rejected");
  assert.equal(merged?.lastSeenAt, "2026-12-20T00:00:00.000Z");
  assert.equal(mergeImport(checked, incoming!), null);
});

test("later discovery checks unknown slugs, retries failures, and leaves known slugs out", () => {
  const known = board({ companyName: "Known", boardSlug: "known" });
  const failed = board({ companyName: "Retry", boardSlug: "retry", atsProvider: "ashby" });
  const fresh = board({ companyName: "Fresh", boardSlug: "fresh", atsProvider: "smartrecruiters" });
  const seeded = board({ companyName: "Seeded", boardSlug: "seeded", atsProvider: "greenhouse" });
  const plan = planIncrementalDiscovery({
    directory: [known, failed, fresh, seeded],
    registry: [
      {
        atsProvider: "workable",
        boardSlug: "known",
        discoveryStatus: "imported",
        lastCheckedAt: null,
      },
      {
        atsProvider: "ashby",
        boardSlug: "retry",
        discoveryStatus: "api_error",
        lastCheckedAt: "2026-12-10T00:00:00.000Z",
      },
    ],
    ingestionKeys: ["greenhouse:seeded"],
  });
  assert.deepEqual(plan.toCheck.map((item) => item.boardSlug), ["fresh"]);
  assert.deepEqual(plan.retries.map((item) => item.boardSlug), ["retry"]);
  assert.equal(plan.alreadyKnown, 2);
  assert.equal(plan.sightings.some((item) => item.key === "greenhouse:seeded"), false);
});

test("a reject is saved and a failed API check stays retryable", () => {
  const rejected = rowFromCheck({
    board: board(),
    existing: null,
    now: NOW,
    probeStatus: 200,
    review: review(),
  });
  assert.equal(rejected.discoveryStatus, "checked");
  assert.equal(rejected.qualificationStatus, "rejected");
  assert.equal(rejected.relevantJobsCount, 0);
  assert.equal(rejected.qualifiedJobsCount, 0);
  assert.equal(rejected.lastCheckedAt, NOW);

  const qualified = rowFromCheck({
    board: board(),
    existing: null,
    now: NOW,
    probeStatus: 200,
    review: review({ qualifyingJobCount: 2, sampledNicheJobs: 3, unsampledNicheJobs: 1, decision: "pending_approval" }),
  });
  assert.equal(qualified.qualificationStatus, "qualified");
  assert.equal(qualified.relevantJobsCount, 4);
  assert.equal(qualified.qualifiedJobsCount, 2);

  const missing = rowFromCheck({ board: board(), existing: null, now: NOW, probeStatus: 404, review: null });
  assert.equal(missing.discoveryStatus, "not_found");
  assert.equal(missing.qualificationStatus, "unavailable");

  const retry = rowFromCheck({ board: board(), existing: rejected, now: "2026-12-18T00:00:00.000Z", probeStatus: 429, review: null });
  assert.equal(retry.discoveryStatus, "api_error");
  assert.equal(retry.lastCheckedAt, "2026-12-18T00:00:00.000Z");
  assert.equal(retry.qualifiedJobsCount, null);
  assert.equal(retry.firstSeenAt, rejected.firstSeenAt);
  assert.equal(probeOutcome(503), "retry");
});

test("the delta lists only slugs that were new to the registry", () => {
  const fresh = rowFromCheck({ board: board(), existing: null, now: NOW, probeStatus: 200, review: review() });
  const older = rowFromCheck({
    board: board({ companyName: "Older", boardSlug: "older", atsProvider: "lever" }),
    existing: null,
    now: NOW,
    probeStatus: 200,
    review: review({ atsProvider: "lever", atsIdentifier: "older" }),
  });
  const delta = selectDeltaRows([older, fresh], ["workable:new-ops"]);
  assert.deepEqual(delta.map((row) => row.boardSlug), ["new-ops"]);
  const csv = renderDeltaCsv(delta);
  assert.match(csv, /^company_name,ats_provider,board_slug,api_url,first_seen_at,last_seen_at,last_checked_at,discovery_status,qualification_status,relevant_jobs_count,qualified_jobs_count\n/);
  assert.equal(csv.includes("older"), false);
  assert.match(csv, /New Ops,workable,new-ops,/);
});

test("an unfinished run resumes the same new-source list", () => {
  const started = openRun(null, NOW);
  const withNew = rememberNewKey(started, "workable:new-ops");
  const resumed = openRun({ ...withNew, done: false }, "2026-12-18T00:00:00.000Z");
  assert.equal(resumed.startedAt, NOW);
  assert.deepEqual(resumed.newKeys, ["workable:new-ops"]);
  assert.deepEqual(openRun({ ...withNew, done: true }, "2026-12-18T00:00:00.000Z").newKeys, []);
});

test("directory rows skip empty boards and keep a regional Lever API", () => {
  const parsed = parseDerivergeDirectory(
    "lever",
    {
      updated: "2026-12-13",
      columns: ["company", "key", "country", "openJobs"],
      rows: [
        ["Open", "OpenCo", "US", 3],
        ["Closed", "closed-co", "US", 0],
      ],
    },
    "https://deriverge.com/tools/data/ats/lever.json",
  );
  assert.deepEqual(parsed.map((item) => item.boardSlug), ["openco"]);
  assert.equal(parsed[0].apiUrl, "https://api.lever.co/v0/postings/openco?mode=json");
  const regional = apiUrlFor("lever", "coinspaid", "https://api.eu.lever.co/v0/postings/coinspaid?mode=json");
  assert.match(regional, /api\.eu\.lever\.co/);
});

test("external directory loading reports a failed source and still keeps the other", async () => {
  const loaded = await loadExternalDirectories(async (url) => {
    if (url.endsWith("workable.json")) {
      return JSON.stringify({
        updated: "2026-12-13",
        columns: ["company", "key", "country", "openJobs"],
        rows: [["Work Co", "work-co", "US", 4]],
      });
    }
    if (url.endsWith("boards.csv")) return "ats,slug,company_name,open_jobs,board_url,api_url\n";
    throw new Error("down");
  });
  assert.equal(loaded.boards.length, 1);
  assert.equal(loaded.boards[0].boardSlug, "work-co");
  assert.ok(loaded.errors.length >= 4);
});

test("a later directory sighting does not change the check", () => {
  const existing = rowFromCheck({ board: board(), existing: null, now: NOW, probeStatus: 200, review: review() });
  const touched = noteSighting(existing, {
    key: "workable:new-ops",
    seenAt: "2026-12-20",
    companyName: "New Ops",
    apiUrl: existing.apiUrl,
  });
  assert.equal(touched?.discoveryStatus, "checked");
  assert.equal(touched?.lastCheckedAt, NOW);
  assert.equal(touched?.lastSeenAt, "2026-12-20T00:00:00.000Z");
  assert.equal(noteSighting(touched!, { key: "workable:new-ops", seenAt: "2026-12-01", companyName: "New Ops", apiUrl: existing.apiUrl }), null);
});

test("registry reads walk every page", async () => {
  const seen: number[] = [];
  const rows = await eachPage(async (from, to) => {
    seen.push(from, to);
    if (from === 0) return { rows: ["a", "b"], error: null };
    return { rows: ["c"], error: null };
  }, 2);
  assert.deepEqual(rows, ["a", "b", "c"]);
  assert.deepEqual(seen, [0, 1, 2, 3]);
});

test("the migration extends the existing board registry", () => {
  const sql = fs.readFileSync(new URL("../../../supabase/migrations/20261217180000_ats_discovery_registry.sql", import.meta.url), "utf8");
  assert.match(sql, /alter table public\.sourcing_discovery_boards/i);
  assert.doesNotMatch(sql, /create table/i);
  assert.match(sql, /ats_provider/);
  assert.match(sql, /importing a row does not mark it checked/i);
});

test("incremental discovery does not write ingestion rows", () => {
  const source = fs.readFileSync(new URL("../../../scripts/sourcing-discover-incremental.ts", import.meta.url), "utf8");
  assert.equal(source.includes("runPipelineGreenhouse"), false);
  assert.equal(source.includes("sourcing_sourced_job"), false);
  assert.equal(/from\("sourcing_sources"\)[\s\S]{0,120}\.insert/.test(source), false);
  assert.equal(/from\("companies"\)/.test(source), false);
});

test("historical exports and the current shortlist import as an unchecked baseline", () => {
  const files = BASELINE_FILES.map((file) => ({
    text: fs.readFileSync(path.join(process.cwd(), "data/ats-discovery", file.name), "utf8"),
    defaultAts: file.defaultAts,
  }));
  const rows = buildBaseline(files, NOW);
  const summary = summarizeRegistry(rows);
  assert.equal(summary.checked, 0);
  assert.ok(summary.rows > 10_000);
  assert.ok(summary.apiError > 0);
  assert.equal(summary.imported + summary.apiError, summary.rows);
  const guidant = rows.find((row) => row.atsProvider === "workable" && row.boardSlug === "guidantfinancial");
  assert.equal(guidant?.companyName, "Guidant Financial");
  assert.equal(guidant?.discoveryStatus, "imported");
  assert.equal(guidant?.lastCheckedAt, null);
  const quoted = rows.find((row) => row.boardSlug === "80000hours");
  assert.equal(quoted?.companyName, "80,000 Hours");
  assert.equal(new Set(rows.map((row) => registryKey(row.atsProvider, row.boardSlug))).size, rows.length);
});
