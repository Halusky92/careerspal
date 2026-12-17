import assert from "node:assert/strict";
import test from "node:test";
import { alertLocations, alertPlaceChoices, isWeeklySendDay, jobMatchesRegion, jobMatchesSavedSearch, normalizeAlertLocations, parseSavedSearch, savedSearchFromAlertBody, savedSearchLabel, serializeSavedSearch } from "./alertPrefs";

const role = {
  title: "Revenue Operations Manager",
  category: "RevOps",
  location: "Remote • United States",
  remote_policy: "Remote",
  salary: "USD 140000-160000 year",
  tools: ["Salesforce"],
  tags: ["HubSpot"],
  keywords: "Notion",
  description: "Daily work in Excel and Slack.",
};

test("a free account mail goes out on Tuesday", () => {
  assert.equal(isWeeklySendDay(new Date("2026-11-17T08:00:00.000Z")), true);
  assert.equal(isWeeklySendDay(new Date("2026-11-20T08:00:00.000Z")), false);
  assert.equal(isWeeklySendDay(new Date("2026-11-18T08:00:00.000Z")), false);
});

test("an empty place list is anywhere, and a chosen country stays that country", () => {
  assert.deepEqual(alertLocations(parseSavedSearch("revops")), []);
  const germany = parseSavedSearch(JSON.stringify({ categories: "revops", locations: ["Germany"] }));
  assert.deepEqual(alertLocations(germany), ["Germany"]);
  assert.equal(jobMatchesSavedSearch({ ...role, location: "Remote - Germany" }, germany), true);
  assert.equal(jobMatchesSavedSearch(role, germany), false);
});

test("a legacy category string still matches that category", () => {
  const search = parseSavedSearch("revops");
  assert.equal(search.minSalary, null);
  assert.deepEqual(search.tools, []);
  assert.equal(jobMatchesSavedSearch(role, search), true);
});

test("salary floor drops a role whose stored pay is below it", () => {
  const search = parseSavedSearch(serializeSavedSearch({ categories: "revops", minSalary: 180000, region: "anywhere", workMode: "any", tools: [] }));
  assert.equal(jobMatchesSavedSearch(role, search), false);
  assert.equal(
    jobMatchesSavedSearch(role, { ...search, minSalary: 120000 }),
    true,
  );
});

test("a Singapore dollar salary does not pass a US dollar floor", () => {
  const search = parseSavedSearch(serializeSavedSearch({ categories: "revops", minSalary: 100000, region: "anywhere", workMode: "any", tools: [] }));
  assert.equal(jobMatchesSavedSearch({ ...role, salary: "SGD 239k a year" }, search), false);
});

test("tools match stored tools and tags, not a mention in the description", () => {
  const withSalesforce = parseSavedSearch(
    serializeSavedSearch({ categories: "revops", minSalary: null, region: "anywhere", workMode: "any", tools: ["Salesforce"] }),
  );
  assert.equal(jobMatchesSavedSearch(role, withSalesforce), true);
  const excelOnly = { ...withSalesforce, tools: ["Excel"] };
  assert.equal(jobMatchesSavedSearch(role, excelOnly), false);
  const both = { ...withSalesforce, tools: ["Salesforce", "HubSpot"] };
  assert.equal(jobMatchesSavedSearch(role, both), true);
  assert.match(savedSearchLabel(serializeSavedSearch(both)), /Salesforce/);
});

test("place and work mode combine, and an old remote region stays a work mode", () => {
  const legacy = parseSavedSearch(JSON.stringify({ categories: "revops", region: "remote" }));
  assert.equal(legacy.region, "anywhere");
  assert.equal(legacy.workMode, "remote");
  const usRemote = { ...legacy, region: "us" as const };
  const remoteUs = { title: "Revenue Operations Manager", location: "Remote • United States", remote_policy: "Remote" };
  const remoteEu = { title: "Revenue Operations Manager", location: "Remote • Germany", remote_policy: "Remote" };
  assert.equal(jobMatchesSavedSearch(remoteUs, usRemote), true);
  assert.equal(jobMatchesSavedSearch(remoteEu, usRemote), false);
});

test("Asia matches an Asia or APAC location and not a European one", () => {
  assert.equal(jobMatchesRegion({ location: "Remote • Singapore" }, "asia"), true);
  assert.equal(jobMatchesRegion({ location: "APAC" }, "asia"), true);
  assert.equal(jobMatchesRegion({ location: "Remote • Germany" }, "asia"), false);
});

test("alert places match the jobs and onboarding catalog", () => {
  const labels = alertPlaceChoices().map((place) => place.label);
  for (const label of ["Canada", "Australia", "United Kingdom", "Ireland", "Germany", "France", "Netherlands", "Spain", "Italy", "Sweden", "Norway", "Denmark", "Finland", "Poland", "Portugal", "Belgium", "Austria", "Switzerland", "Czech Republic", "Romania"]) {
    assert.equal(labels.includes(label), true, label);
  }
  assert.equal(labels.includes("Europe / EMEA"), false);
  assert.equal(labels.indexOf("North America") < labels.indexOf("Canada"), true);
  assert.equal(labels.indexOf("Canada") < labels.indexOf("Europe"), true);
  assert.equal(labels.indexOf("Europe") < labels.indexOf("Germany"), true);
  assert.equal(labels.indexOf("Asia") < labels.indexOf("Oceania"), true);
  assert.equal(labels.indexOf("Oceania") < labels.indexOf("Australia"), true);
});

test("a saved alert stores the same places as a jobs search", () => {
  const fromJobs = savedSearchFromAlertBody({
    query: "revops",
    location: "Canada || Australia || Germany",
    workMode: "Remote",
    tools: ["Salesforce", "HubSpot", "Zapier"],
  });
  assert.deepEqual(fromJobs.locations, ["Canada", "Australia", "Germany"]);
  assert.equal(fromJobs.workMode, "remote");
  assert.equal(fromJobs.toolsMatch, "any");
  const raw = serializeSavedSearch(fromJobs);
  const parsed = parseSavedSearch(raw);
  assert.deepEqual(parsed.locations, ["Canada", "Australia", "Germany"]);
  const placed = { ...role, tools: ["Salesforce"], tags: [], keywords: "" };
  assert.equal(jobMatchesSavedSearch({ ...placed, location: "Remote • Canada" }, parsed), true);
  assert.equal(jobMatchesSavedSearch({ ...placed, location: "Sydney, Australia" }, parsed), true);
  assert.equal(jobMatchesSavedSearch({ ...placed, location: "Berlin, Germany" }, parsed), true);
  assert.equal(jobMatchesSavedSearch({ ...placed, location: "Remote • United States" }, parsed), false);
  assert.match(savedSearchLabel(raw), /Canada, Australia, Germany/);
  assert.deepEqual(normalizeAlertLocations("United States || Canada"), ["United States", "Canada"]);
});

test("an older United States alert still matches that country", () => {
  const search = parseSavedSearch(JSON.stringify({ categories: "revops", region: "us" }));
  assert.deepEqual(search.locations, []);
  assert.equal(jobMatchesSavedSearch({ ...role, location: "Remote • United States" }, search), true);
  assert.equal(jobMatchesSavedSearch({ ...role, location: "Remote • Germany" }, search), false);
  assert.equal(jobMatchesRegion({ location: "Remote • Germany" }, "europe"), true);
});

test("selected tools match any tool unless match all is on", () => {
  const salesforceOnly = { ...role, tools: ["Salesforce"], tags: [], keywords: "" };
  const search = savedSearchFromAlertBody({
    query: "revops",
    tools: ["Salesforce", "HubSpot", "Zapier"],
  });
  assert.equal(search.toolsMatch, "any");
  assert.equal(jobMatchesSavedSearch(salesforceOnly, search), true);
  const all = { ...search, toolsMatch: "all" as const };
  assert.equal(jobMatchesSavedSearch(salesforceOnly, all), false);
  assert.equal(jobMatchesSavedSearch({ ...salesforceOnly, tools: ["Salesforce", "HubSpot", "Zapier"] }, all), true);
  const stored = parseSavedSearch(serializeSavedSearch(all));
  assert.equal(stored.toolsMatch, "all");
  assert.match(savedSearchLabel(serializeSavedSearch(all)), /all of Salesforce, HubSpot, Zapier/);
});
