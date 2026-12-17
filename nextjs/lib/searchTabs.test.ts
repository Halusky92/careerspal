import assert from "node:assert/strict";
import test from "node:test";
import {
  addExtraTab,
  canAddSearchTab,
  defaultSearchTabs,
  emptySearchTabFilters,
  openJobsSearch,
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
