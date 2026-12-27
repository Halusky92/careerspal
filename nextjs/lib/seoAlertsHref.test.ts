import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { alertsAuthHref, seoAlertsHref } from "./seoAlertsHref";
import { unitedStatesMarketPageByPath } from "./unitedStatesMarketPages";

test("the remote United States revenue operations page keeps RevOps, United States, and Remote", () => {
  const page = unitedStatesMarketPageByPath("/remote-united-states-revenue-operations-jobs");
  assert.ok(page);
  assert.equal(page?.hub, "revops");
  assert.equal(page?.workMode, "remote");
  assert.equal(
    seoAlertsHref({
      category: page?.hub,
      location: "United States",
      workMode: page?.workMode,
    }),
    "/alerts?category=revops&location=United+States&workMode=remote",
  );
});

test("SEO landing families keep the filters that define the page", () => {
  assert.equal(seoAlertsHref({ category: "revops", workMode: "remote" }), "/alerts?category=revops&workMode=remote");
  assert.equal(seoAlertsHref({ category: "operations" }), "/alerts?category=operations");
  assert.equal(
    seoAlertsHref({ location: "Canada", workMode: "remote" }),
    "/alerts?location=Canada&workMode=remote",
  );
  assert.equal(seoAlertsHref({ location: "United States" }), "/alerts?location=United+States");
  assert.equal(seoAlertsHref({ salaryMin: 150000 }), "/alerts?salaryMin=150000");
  assert.equal(seoAlertsHref({ salaryMin: 200000 }), "/alerts");
  assert.equal(seoAlertsHref({}), "/alerts");
  assert.equal(
    seoAlertsHref({ sheet: "companies", companies: ["Wing", "acme-ops"] }),
    "/alerts?sheet=companies&companies=wing%2Cacme-ops",
  );
});

test("guest signup returns to the alerts URL with the same filters", () => {
  const from = seoAlertsHref({
    category: "revops",
    location: "United States",
    workMode: "remote",
  });
  assert.equal(
    alertsAuthHref(from),
    "/auth?from=%2Falerts%3Fcategory%3Drevops%26location%3DUnited%2BStates%26workMode%3Dremote",
  );
  assert.equal(alertsAuthHref("/jobs"), "/auth?from=%2Falerts");
});

test("every SEO landing header builds Email alerts from the page filters", () => {
  const files = [
    "../components/UnitedStatesMarketScreen.tsx",
    "../components/ProfessionScreen.tsx",
    "../components/RemoteRoleScreen.tsx",
    "../components/TitleHubScreen.tsx",
    "../components/SeoSliceScreen.tsx",
    "../app/alerts/AlertsClient.tsx",
  ];
  for (const file of files) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(source, /seoAlertsHref/);
  }
  const alerts = fs.readFileSync(new URL("../app/alerts/AlertsClient.tsx", import.meta.url), "utf8");
  assert.match(alerts, /alertsAuthHref/);
  assert.equal(alerts.includes('href="/auth?from=%2Falerts"'), false);
  assert.equal(alerts.includes('href="/auth?from=%2Falerts%3Fsheet%3Dcompanies"'), false);

  const us = fs.readFileSync(new URL("../components/UnitedStatesMarketScreen.tsx", import.meta.url), "utf8");
  assert.match(us, /location: "United States"/);
  assert.match(us, /workMode: page\.workMode/);
});
