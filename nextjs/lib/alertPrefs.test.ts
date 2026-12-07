import assert from "node:assert/strict";
import test from "node:test";
import { isTwiceWeeklySendDay, jobMatchesRegion, jobMatchesSavedSearch, parseSavedSearch, savedSearchLabel, serializeSavedSearch } from "./alertPrefs";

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

test("account mail goes out Tuesday and Friday", () => {
  assert.equal(isTwiceWeeklySendDay(new Date("2026-11-17T08:00:00.000Z")), true);
  assert.equal(isTwiceWeeklySendDay(new Date("2026-11-20T08:00:00.000Z")), true);
  assert.equal(isTwiceWeeklySendDay(new Date("2026-11-18T08:00:00.000Z")), false);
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
