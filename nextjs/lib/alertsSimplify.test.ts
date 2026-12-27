import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("the alerts page keeps filters and uses the simpler signup layout", () => {
  const client = fs.readFileSync(new URL("../app/alerts/AlertsClient.tsx", import.meta.url), "utf8");
  const page = fs.readFileSync(new URL("../app/alerts/page.tsx", import.meta.url), "utf8");
  const places = fs.readFileSync(new URL("../components/AlertPlaceSearch.tsx", import.meta.url), "utf8");

  assert.match(client, /Your next job\. Straight to your inbox\./);
  assert.match(client, /Get new roles that match your preferences\. No daily searching\./);
  assert.match(client, /AlertPlaceSearch/);
  assert.match(client, /Job categories/);
  assert.match(client, /Minimum salary/);
  assert.match(client, /Advanced filters & tools/);
  assert.match(client, /Create my free job alert/);
  assert.match(client, /Free: Weekly alerts every Tuesday\./);
  assert.match(client, /Premium: Instant alerts for new matches\./);
  assert.match(client, /Unsubscribe anytime\./);
  assert.match(client, /seoAlertsHref/);
  assert.match(client, /alertsAuthHref/);
  assert.match(client, /type="range"/);
  assert.match(client, /toggleCategory/);
  assert.match(client, /setRemoteOn/);
  assert.match(client, /setHybridOn/);
  assert.match(client, /Match all selected tools/);
  assert.equal(client.includes("Create an account"), false);
  assert.equal(client.includes("AlertPlacePicker"), false);
  assert.equal(page.includes("AlertsCornerBoat"), false);
  assert.match(places, /role="combobox"/);
  assert.match(places, /Search locations/);
  assert.match(places, /Anywhere/);
  assert.match(places, /M5 7.5 10 12.5 15 7.5/);
  assert.match(client, /category/);
  assert.match(client, /pt-6 text-center text-white/);
  assert.match(client, /Free: follow up to 3 companies, weekly alerts\./);
  assert.match(client, /Premium: unlimited companies, instant alerts\./);
  assert.equal(client.includes("invisible"), false);
});
