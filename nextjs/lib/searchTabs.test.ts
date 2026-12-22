import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import type { Job } from "../types";
import { boardQueryString, filtersFromSearchParams, matchPublicBoard } from "./boardListQuery";
import { compassBoardFilters, compassJobsHref, compassMatchJobs, parseCompassAnswers } from "./compass";
import {
  addExtraTab,
  boardFiltersFromSearchTab,
  canAddSearchTab,
  defaultSearchTabs,
  emptySearchTabFilters,
  filtersToApplyOnOpen,
  openJobsSearch,
  parseSearchTabFilters,
  saveSearchTab,
  sameSearchFilters,
  searchFiltersFromParams,
  visibleSearchTabs,
  writeCompassTab,
  type SearchTabFilters,
} from "./searchTabs";

const remote: SearchTabFilters = {
  ...emptySearchTabFilters(),
  query: "deal desk",
  location: "United States",
  category: "revops",
  workMode: "Remote",
  seniority: "senior",
  salaryMin: 100000,
};

test("guests have no tabs and no way to add one", () => {
  const record = defaultSearchTabs();
  assert.deepEqual(visibleSearchTabs(record, "guest"), []);
  assert.equal(canAddSearchTab(record, "guest"), false);
  assert.equal(addExtraTab(record, "guest"), null);
  assert.equal(openJobsSearch({ tier: "guest", record, urlTab: "compass", urlFilters: remote }).active, null);
});

test("an account starts with a blank search and the Compass tab", () => {
  const record = defaultSearchTabs();
  assert.deepEqual(visibleSearchTabs(record, "registered"), ["blank", "compass"]);
  assert.equal(canAddSearchTab(record, "registered"), false);
  assert.equal(addExtraTab(record, "registered"), null);
  const open = openJobsSearch({
    tier: "registered",
    record,
    urlTab: null,
    urlFilters: emptySearchTabFilters(),
  });
  assert.equal(open.active, "blank");
  assert.deepEqual(open.apply, emptySearchTabFilters());
});

test("a filled address keeps those filters until a tab is chosen", () => {
  const record = defaultSearchTabs();
  const open = openJobsSearch({
    tier: "registered",
    record,
    urlTab: null,
    urlFilters: remote,
  });
  assert.equal(open.active, "blank");
  assert.equal(open.apply, null);
});

test("saving writes the open tab only", () => {
  const start = defaultSearchTabs();
  const saved = saveSearchTab(start, "blank", remote, "registered");
  assert.ok(saved);
  assert.deepEqual(saved.blank, remote);
  assert.deepEqual(saved.compass, emptySearchTabFilters());
  assert.equal(saved.extra, null);
  const compass = saveSearchTab(saved, "compass", { ...remote, query: "revops" }, "registered");
  assert.equal(compass?.compass.query, "revops");
  assert.equal(compass?.blank.query, "deal desk");
});

test("running Compass again updates the Compass tab only", () => {
  const hand = saveSearchTab(defaultSearchTabs(), "blank", remote, "registered");
  assert.ok(hand);
  const withExtra = addExtraTab(hand, "paid");
  assert.ok(withExtra?.extra);
  const custom = saveSearchTab(withExtra, "extra", { ...emptySearchTabFilters(), query: "systems" }, "paid");
  assert.ok(custom?.extra);
  const next = writeCompassTab(custom, {
    work: ["remote", "hybrid"],
    seniority: "senior",
    salaryMin: 80000,
    locations: ["United States"],
    roles: ["deal-desk"],
    looking: "weeks",
    applied: null,
  });
  assert.equal(next.compass.workMode, "Remote,Hybrid");
  assert.equal(next.compass.salaryMin, 80000);
  assert.equal(next.compass.salaryMax, 0);
  assert.deepEqual(next.compass.tools, []);
  assert.equal(next.compass.query, "deal desk");
  assert.deepEqual(next.blank, remote);
  assert.equal(next.extra?.query, "systems");
});

test("Premium can add one tab and Compass never creates it", () => {
  const record = defaultSearchTabs();
  assert.equal(canAddSearchTab(record, "paid"), true);
  const added = addExtraTab(record, "paid");
  assert.ok(added?.extra);
  assert.deepEqual(visibleSearchTabs(added, "paid"), ["blank", "compass", "extra"]);
  assert.equal(canAddSearchTab(added, "paid"), false);
  assert.equal(addExtraTab(added, "paid"), added);
  assert.equal(saveSearchTab(record, "extra", remote, "paid"), null);
  assert.equal(saveSearchTab(added, "extra", remote, "registered"), null);
  const kept = writeCompassTab(record, { work: ["remote"], seniority: null, salaryMin: null, locations: [], roles: [], looking: null, applied: null });
  assert.equal(kept.extra, null);
  assert.equal(kept.compass.workMode, "Remote");
});

test("a free account does not see a Premium tab that was stored earlier", () => {
  const added = addExtraTab(defaultSearchTabs(), "paid");
  assert.ok(added);
  assert.deepEqual(visibleSearchTabs(added, "registered"), ["blank", "compass"]);
  const open = openJobsSearch({
    tier: "registered",
    record: added,
    urlTab: "extra",
    urlFilters: emptySearchTabFilters(),
  });
  assert.equal(open.active, "blank");
});

test("All jobs opens clear, and Compass opens the saved search", () => {
  const record = { ...defaultSearchTabs(), blank: remote, compass: remote };
  const blank = openJobsSearch({
    tier: "registered",
    record,
    urlTab: "blank",
    urlFilters: emptySearchTabFilters(),
  });
  assert.equal(blank.active, "blank");
  assert.deepEqual(blank.apply, emptySearchTabFilters());
  const compass = openJobsSearch({
    tier: "registered",
    record,
    urlTab: "compass",
    urlFilters: emptySearchTabFilters(),
  });
  assert.equal(compass.active, "compass");
  assert.deepEqual(compass.apply, remote);
  const visiting = openJobsSearch({
    tier: "registered",
    record,
    urlTab: null,
    urlFilters: remote,
  });
  assert.equal(visiting.active, "blank");
  assert.equal(visiting.apply, null);
});

test("a finished Compass onboard fills the Compass tab with that saved search", () => {
  const answers = parseCompassAnswers({
    work: ["remote", "hybrid"],
    seniority: "senior",
    salaryMin: 100000,
    locations: ["United States", "Canada"],
    roles: ["deal-desk", "sales-ops"],
    looking: "weeks",
    applied: null,
  });
  const record = writeCompassTab(defaultSearchTabs(), answers);
  const params = new URLSearchParams(compassJobsHref(answers).split("?")[1]);
  const urlFilters = searchFiltersFromParams(params);
  assert.equal(params.get("tab"), "compass");
  assert.equal(sameSearchFilters(urlFilters, record.compass), true);
  const open = openJobsSearch({
    tier: "registered",
    record,
    urlTab: params.get("tab"),
    urlFilters,
  });
  assert.equal(open.active, "compass");
  assert.deepEqual(filtersToApplyOnOpen(open, record.compass), record.compass);
  assert.equal(filtersToApplyOnOpen(open, null), null);
  const elsewhere = openJobsSearch({
    tier: "registered",
    record,
    urlTab: "blank",
    urlFilters: emptySearchTabFilters(),
  });
  assert.deepEqual(filtersToApplyOnOpen(elsewhere, record.compass), emptySearchTabFilters());
});

test("the Compass tab opens from its address when the filters are already there", () => {
  const record = writeCompassTab(defaultSearchTabs(), {
    work: ["remote"],
    seniority: "senior",
    salaryMin: 100000,
    locations: ["United States"],
    roles: ["deal-desk"],
    looking: null,
    applied: null,
  });
  const params = new URLSearchParams("tab=compass&workMode=Remote&seniority=senior&salaryMin=100000&location=United%20States&query=deal%20desk&category=revops");
  const open = openJobsSearch({
    tier: "registered",
    record,
    urlTab: params.get("tab"),
    urlFilters: searchFiltersFromParams(params),
  });
  assert.equal(open.active, "compass");
  assert.equal(open.apply, null);
  assert.equal(sameSearchFilters(searchFiltersFromParams(params), record.compass), true);
});

test("each filter column closes when a value is picked, and a set value is highlighted", () => {
  const ui = fs.readFileSync(new URL("../components/CompactBoardFilters.tsx", import.meta.url), "utf8");
  assert.match(ui, /const pick = \(next: Partial<CompactFilterValue>\) => \{\s*patch\(next\);\s*setOpen\(null\);\s*\}/);
  assert.match(ui, /SELECTED_FILL = "bg-\[#ECFDF5\]"/);
  assert.match(ui, /active \? "cp-filter-set"/);
  assert.match(ui, /active\s*\?\s*`border-\[#0D9488\] \$\{SELECTED_FILL\}/);
  const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.cp-filter-panel button\[aria-expanded\]\.cp-filter-set \{\s*background-color: #0F766E;/);
  assert.match(css, /\.cp-choice-menu \{\s*background-color: #302B46 !important;\s*border-color: #514A68 !important;\s*color: #E2DFEB !important;/);
  assert.match(css, /accent-color: #147D7A;/);
  assert.match(css, /background-color: #3D3755 !important;/);
  assert.match(ui, /ChoiceMenu/);
  assert.match(ui, /data-cp-choice-menu|ChoiceMenu/);
  const column = (start: string, end: string) => ui.slice(ui.indexOf(start), ui.indexOf(end));
  for (const [start, end] of [
    ['open === "location"', 'quiet ? null'],
    ['open === "category"', 'open === "position"'],
    ['open === "position"', 'open === "experience"'],
    ['open === "experience"', 'open === "salary"'],
    ['open === "salary"', 'open === "tools"'],
    ['open === "tools"', 'open === "posted"'],
    ['open === "posted"', ""],
  ] as const) {
    const block = end ? column(start, end) : ui.slice(ui.indexOf(start));
    assert.match(block, /pick\(/, start);
  }
});

test("Save stays off All jobs and a finished Compass flow stores that search", () => {
  const board = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  const hook = fs.readFileSync(new URL("../components/useJobsSearchTabs.ts", import.meta.url), "utf8");
  const screen = fs.readFileSync(new URL("../components/compass/CompassScreen.tsx", import.meta.url), "utf8");
  assert.match(board, /\{searchTabs\.canSave \? \(/);
  assert.match(hook, /canSave: active === "compass"/);
  assert.equal(hook.includes('active === "compass" || active === "extra"'), false);
  assert.match(hook, /if \(!currentRecord \|\| tab !== "compass"/);
  assert.match(hook, /id === "blank" \? emptySearchTabFilters\(\)/);
  assert.match(hook, /filtersToApplyOnOpen\(open, committedCompass\.current\)/);
  assert.match(screen, /markCompassSearchPending\(\)/);
  assert.match(screen, /Browse matches/);
  assert.match(screen, /Keep browsing for free/);
});

test("the jobs board puts sort and saved on the tab row", () => {
  const board = fs.readFileSync(new URL("../components/FindJobs.tsx", import.meta.url), "utf8");
  const tabs = fs.readFileSync(new URL("../components/SearchTabsBar.tsx", import.meta.url), "utf8");
  const row = board.slice(board.indexOf("jobsBoardRow ? ("), board.indexOf(") : searchTabs.show ?"));
  assert.match(row, /flex max-w-xl flex-wrap items-end gap-x-3 gap-y-2 lg:max-w-\[calc\(13\.75rem\+1rem\+36rem\)\] lg:flex-nowrap/);
  assert.match(row, /<SearchTabsBar/);
  assert.match(row, /embedded/);
  assert.match(row, /\{sortControls\}/);
  assert.equal(row.includes(">Jobs</h2>"), false);
  assert.match(tabs, /embedded \? "max-w-full shrink-0 lg:min-w-0 lg:flex-1" : "mb-3"/);
  const listStart = board.indexOf("{jobsBoardRow ? null : (");
  const list = board.slice(listStart, board.indexOf("activeSummary", listStart));
  assert.match(list, /text-lg font-semibold text-white">Jobs</);
  assert.match(board, /cp-job-stack min-w-0 \[overflow-anchor:none\]\$\{jobsBoardRow \? "" : " mt-1\.5"\}/);
  const pending = fs.readFileSync(new URL("../components/JobsBoardPending.tsx", import.meta.url), "utf8");
  assert.match(pending, /Compass className="h-32 w-32 text-\[#5eead4\]" spinning/);
});

test("a compass tab keeps tools and employment and an older row stays today's board", () => {
  const hand = saveSearchTab(defaultSearchTabs(), "blank", remote, "registered");
  assert.ok(hand);
  const withExtra = addExtraTab(hand, "paid");
  assert.ok(withExtra?.extra);
  const custom = saveSearchTab(withExtra, "extra", { ...emptySearchTabFilters(), query: "systems" }, "paid");
  assert.ok(custom?.extra);
  const next = writeCompassTab(custom, {
    work: ["remote"],
    seniority: "senior",
    salaryMin: 100000,
    locations: ["United States"],
    roles: ["deal-desk"],
    tools: ["Salesforce", "HubSpot"],
    employment: ["Full-time", "Contract"],
  });
  assert.deepEqual(next.compass.tools, ["Salesforce", "HubSpot"]);
  assert.equal(next.compass.toolsMatch, "any");
  assert.deepEqual(next.compass.employment, ["Full-time", "Contract"]);
  assert.deepEqual(next.blank, remote);
  assert.equal(next.extra?.query, "systems");

  const older = parseSearchTabFilters({
    query: "deal desk",
    location: "United States",
    category: "revops",
    workMode: "Remote",
    seniority: "senior",
    salaryMin: 100000,
    tools: [],
    posted: "any",
  });
  assert.deepEqual(older.employment, []);
  assert.equal(older.toolsMatch, "all");
  assert.equal(sameSearchFilters(emptySearchTabFilters(), { ...emptySearchTabFilters(), toolsMatch: "any" }), false);
  assert.equal(sameSearchFilters(emptySearchTabFilters(), { ...emptySearchTabFilters(), employment: ["Part-time"] }), false);
  assert.equal(
    sameSearchFilters(
      { ...emptySearchTabFilters(), employment: ["Contract", "Full-time"] },
      { ...emptySearchTabFilters(), employment: ["Full-time", "Contract"] },
    ),
    true,
  );
  assert.equal(parseSearchTabFilters({ tools: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] }).tools.length, 8);
});

test("a compass tab matches the address and the board for the same answers", () => {
  const now = Date.parse("2026-12-14T16:00:00.000Z");
  const card = (partial: Partial<Job> & Pick<Job, "id">): Job => ({
    id: partial.id,
    title: partial.title || "Revenue Operations Manager",
    company: "Acme",
    logo: "",
    location: "Remote • United States",
    type: partial.type || "Full-time",
    salary: "$120k–$150k",
    postedAt: "",
    category: "Operations",
    description: partial.description || "",
    tags: partial.tags || [],
    tools: partial.tools || [],
    keywords: partial.keywords,
    hoursPerWeek: partial.hoursPerWeek,
    remotePolicy: "Remote",
    applyUrl: `https://example.com/jobs/${partial.id}`,
    origin: "greenhouse",
    publishedAt: "2026-11-01T00:00:00.000Z",
    timestamp: Date.parse("2026-11-01T00:00:00.000Z"),
    status: "published",
  });
  const cards = [
    card({ id: "sf", tools: ["Salesforce"], type: "Full-time" }),
    card({ id: "hs", tools: ["HubSpot"], type: "Contract" }),
    card({ id: "both", tools: ["Salesforce", "HubSpot"], type: "Part-time" }),
    card({ id: "prose", tools: [], description: "We use Salesforce across the company", type: "Full-time" }),
  ];
  const answers = parseCompassAnswers({
    roles: ["revops"],
    tools: ["Salesforce", "HubSpot"],
    employment: ["Full-time", "Contract"],
  });
  const ids = (jobs: Job[]) => jobs.map((job) => job.id);
  const fromAnswers = ids(compassMatchJobs(cards, answers, now));
  const fromFilters = ids(matchPublicBoard(cards, compassBoardFilters(answers), now));
  const fromAddress = ids(
    matchPublicBoard(cards, filtersFromSearchParams(new URLSearchParams(boardQueryString(compassBoardFilters(answers)))), now),
  );
  const tab = writeCompassTab(defaultSearchTabs(), answers).compass;
  const fromTab = ids(matchPublicBoard(cards, boardFiltersFromSearchTab(tab), now));
  assert.deepEqual(fromFilters, fromAnswers);
  assert.deepEqual(fromAddress, fromAnswers);
  assert.deepEqual(fromTab, fromAnswers);
  assert.deepEqual([...fromAnswers].sort(), ["hs", "sf"]);
});
