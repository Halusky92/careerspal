import assert from "node:assert/strict";
import test from "node:test";
import { jobListsUnitedStates, jobMatchesLocationQuery, locationFilterOptions, locationSelectionLabel, onboardLocationFacet, placesOnJob, placesOnJobCallCount, preferUnitedStates, resetPlacesOnJobCallCount, workModeFromPlaceLabel } from "./locationFilter";
import { BROWSE_REGIONS } from "./placeCatalog";

test("anywhere keeps every country and the default order leads with the United States", () => {
  const germany = { id: "de", location: "Remote - Germany", remotePolicy: "Remote" };
  const unitedStates = { id: "us", location: "Remote • United States", remotePolicy: "Remote" };
  const anywhere = { id: "open", location: "Remote", remotePolicy: "Remote" };
  assert.equal(jobListsUnitedStates(unitedStates), true);
  assert.equal(jobListsUnitedStates(germany), false);
  assert.equal(jobListsUnitedStates(anywhere), false);
  assert.deepEqual(
    preferUnitedStates([germany, anywhere, unitedStates]).map((job) => job.id),
    ["us", "de", "open"],
  );
  assert.equal(jobMatchesLocationQuery(germany, "Germany"), true);
  assert.equal(jobMatchesLocationQuery(anywhere, "Germany"), false);
});

test("place options keep countries and cities, and leave remote to work mode", () => {
  const options = locationFilterOptions([
    { location: "Remote • United States", remotePolicy: "Remote" },
    { location: "San Francisco, CA", remotePolicy: "Hybrid" },
    { location: "Remote • United Kingdom", remotePolicy: "Remote" },
  ]);
  const labels = options.map((item) => item.label);
  assert.equal(labels.includes("Remote"), false);
  assert.equal(labels.includes("Hybrid"), false);
  assert.equal(labels.includes("United States"), true);
  assert.equal(labels.includes("San Francisco"), true);
  assert.equal(labels.includes("United Kingdom"), true);
  assert.equal(
    jobMatchesLocationQuery({ location: "Remote • United States", remotePolicy: "Remote" }, "United States"),
    true,
  );
  assert.equal(
    jobMatchesLocationQuery({ location: "Remote • Germany", remotePolicy: "Remote" }, "United States"),
    false,
  );
  assert.equal(jobMatchesLocationQuery({ location: "San Francisco, CA", remotePolicy: "Hybrid" }, "San Francisco"), true);
  assert.equal(
    jobMatchesLocationQuery(
      {
        location: "Remote",
        remotePolicy: "Remote",
        description: "Candidates must be based in the United States.",
      },
      "United States",
    ),
    true,
  );
  assert.equal(workModeFromPlaceLabel("Remote"), "Remote");
  assert.equal(workModeFromPlaceLabel("On-site"), "Onsite");
  assert.equal(workModeFromPlaceLabel("United States"), null);
  const american = [
    { location: "Austin, TX", remotePolicy: "" },
    { location: "Seattle, WA", remotePolicy: "Hybrid" },
    { location: "Chicago, IL", remotePolicy: "" },
    { location: "Boise, ID", remotePolicy: "" },
    { location: "USA", remotePolicy: "Remote" },
    { location: "London, UK", remotePolicy: "Remote" },
    { location: "Singapore", remotePolicy: "" },
  ];
  for (const job of american.slice(0, 5)) {
    assert.equal(jobMatchesLocationQuery(job, "United States"), true, job.location);
  }
  assert.equal(jobMatchesLocationQuery(american[5], "United States"), false);
  assert.equal(jobMatchesLocationQuery(american[5], "Europe"), true);
  assert.equal(jobMatchesLocationQuery(american[5], "United Kingdom"), true);
  assert.equal(jobMatchesLocationQuery(american[5], "London"), true);
  assert.equal(jobMatchesLocationQuery(american[6], "Asia"), true);
  assert.equal(jobMatchesLocationQuery(american[6], "Singapore"), true);
  const menu = locationFilterOptions(american);
  const menuLabels = menu.map((item) => item.label);
  assert.equal(menuLabels.filter((label) => label === "United States").length, 1);
  assert.equal(menuLabels.includes("USA"), false);
  assert.equal(menuLabels.includes("US"), false);
  assert.equal(menuLabels.includes("Austin"), true);
  assert.equal(menuLabels.includes("Boise"), true);
  assert.equal(menuLabels.includes("North America"), true);
  assert.equal(menuLabels.includes("Europe"), true);
  assert.equal(menuLabels.includes("Asia"), true);
  assert.equal(menuLabels.includes("Remote"), false);
  const us = menu.find((item) => item.label === "United States");
  const austin = menu.find((item) => item.label === "Austin");
  assert.equal(us && us.depth < (austin ? austin.depth : 0), true);
  assert.equal(jobMatchesLocationQuery({ location: "Remote, Texas, United States, AMER", remotePolicy: "Remote" }, "United States"), true);
  assert.equal(locationFilterOptions([{ location: "Remote, Texas, United States, AMER", remotePolicy: "Remote" }]).some((item) => item.label === "Amer"), false);
  assert.equal(jobMatchesLocationQuery({ location: "Remote - Canada: Select locations", remotePolicy: "Remote" }, "Canada"), true);
  assert.equal(locationFilterOptions([{ location: "Remote - Canada: Select locations", remotePolicy: "Remote" }]).some((item) => item.label === "Canada On"), false);
  assert.equal(locationFilterOptions([{ location: "Canada - Remote (ON, AB, BC, or NS Only)", remotePolicy: "Remote" }]).some((item) => /only/i.test(item.label)), false);
  assert.equal(jobMatchesLocationQuery({ location: "Canada - Remote (ON, AB, BC, or NS Only)", remotePolicy: "Remote" }, "Canada"), true);
  assert.deepEqual(
    [...BROWSE_REGIONS],
    ["North America", "Latin America", "Europe", "Asia", "Oceania"],
  );
  assert.equal(BROWSE_REGIONS.includes("Africa" as (typeof BROWSE_REGIONS)[number]), false);
  assert.equal(jobMatchesLocationQuery({ location: "Colombia", remotePolicy: "Remote" }, "Latin America"), true);
  assert.equal(jobMatchesLocationQuery({ location: "Brazil", remotePolicy: "Remote" }, "Latin America"), true);
  assert.equal(jobMatchesLocationQuery({ location: "Remote, LATAM", remotePolicy: "Remote" }, "Latin America"), true);
  assert.equal(jobMatchesLocationQuery({ location: "New Mexico", remotePolicy: "" }, "Latin America"), false);
  assert.equal(jobMatchesLocationQuery({ location: "Austin, United States", remotePolicy: "" }, "Latin America"), false);
});

test("a disambiguated city label matches only that city", () => {
  const massachusetts = { location: "Cambridge, United States", remotePolicy: "Hybrid" };
  const england = { location: "Cambridge, United Kingdom", remotePolicy: "Hybrid" };
  assert.equal(jobMatchesLocationQuery(massachusetts, "Cambridge, United States"), true);
  assert.equal(jobMatchesLocationQuery(massachusetts, "Cambridge, United Kingdom"), false);
  assert.equal(jobMatchesLocationQuery(england, "Cambridge, United Kingdom"), true);
  assert.equal(jobMatchesLocationQuery(england, "Cambridge, United States"), false);
  assert.equal(jobMatchesLocationQuery(massachusetts, "Cambridge"), true);
});

test("several selected places keep a short label and one place keeps its name", () => {
  assert.equal(locationSelectionLabel([]), "Location");
  assert.equal(locationSelectionLabel(["United States"]), "United States");
  assert.equal(locationSelectionLabel(["United States", "Canada"]), "United States + 1");
  assert.equal(locationSelectionLabel(["United States", "Canada", "Germany"]), "United States + 2");
});

test("onboard city states parse each listing once", () => {
  const cities = [
    "Austin, TX",
    "Seattle, WA",
    "Chicago, IL",
    "Boston, MA",
    "Denver, CO",
    "Atlanta, GA",
    "Dallas, TX",
    "Miami, FL",
    "Portland, OR",
    "Nashville, TN",
    "Raleigh, NC",
    "Salt Lake City, UT",
  ];
  const jobs = Array.from({ length: 48 }, (_, index) => ({
    location: `${cities[index % cities.length]}, United States`,
    remotePolicy: "Hybrid",
  }));
  resetPlacesOnJobCallCount();
  const options = onboardLocationFacet(jobs);
  const cityRows = options.filter((item) => item.kind === "city");
  assert.equal(cityRows.length >= cities.length, true);
  assert.equal(placesOnJobCallCount(), jobs.length);
  assert.equal(options.find((item) => item.label === "Austin")?.state, "Texas");
  assert.equal(options.find((item) => item.label === "Seattle")?.count, 4);
});

test("a stored exclusion suffix is not treated as the job city", () => {
  const ids = placesOnJob({
    location: "United States · excluding Washington, California, New York",
    remotePolicy: "Remote",
  });
  assert.equal(ids.has("us"), true);
  assert.equal([...ids].some((id) => id.includes("new-york") || id.endsWith(":new-york")), false);
});
