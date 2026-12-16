import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { companyFollowAllowed, companySaveIntent, isCompanySlug } from "./savedCompanies";

test("a guest heart sends the person to sign in and keeps the company", () => {
  const intent = companySaveIntent({
    signedIn: false,
    slug: "Acme-Ops",
    saved: false,
    returnTo: "/companies?hub=revops",
  });
  assert.deepEqual(intent, {
    kind: "sign-in",
    href: "/auth?from=%2Fcompanies%3Fhub%3Drevops",
    pendingSlug: "acme-ops",
  });
});

test("a free account follows 1 to 3 companies and the next one is Premium", () => {
  assert.equal(companyFollowAllowed({ premium: false, savedCount: 0, alreadySaved: false }), true);
  assert.equal(companyFollowAllowed({ premium: false, savedCount: 2, alreadySaved: false }), true);
  assert.equal(companyFollowAllowed({ premium: false, savedCount: 3, alreadySaved: false }), false);
  assert.equal(companyFollowAllowed({ premium: false, savedCount: 3, alreadySaved: true }), true);
  assert.equal(companyFollowAllowed({ premium: true, savedCount: 12, alreadySaved: false }), true);
});

test("a signed-in heart saves and unsaves without sending mail", () => {
  assert.deepEqual(
    companySaveIntent({ signedIn: true, slug: "acme", saved: false, returnTo: "/companies/acme" }),
    { kind: "persist", method: "POST", slug: "acme" },
  );
  assert.deepEqual(
    companySaveIntent({ signedIn: true, slug: "acme", saved: true, returnTo: "/companies/acme" }),
    { kind: "persist", method: "DELETE", slug: "acme" },
  );
  assert.equal(isCompanySlug("not a slug"), false);
  assert.equal(companySaveIntent({ signedIn: true, slug: "../x", saved: false, returnTo: "/companies" }).kind, "ignore");
});

test("saving a company does not send a free instant alert", () => {
  const route = readFileSync(new URL("../app/api/saved-companies/route.ts", import.meta.url), "utf8");
  const button = readFileSync(new URL("../components/SaveCompanyButton.tsx", import.meta.url), "utf8");
  const digest = readFileSync(new URL("./alerts/sendDigest.ts", import.meta.url), "utf8");
  assert.equal(route.includes("sendDigest"), false);
  assert.equal(route.includes("Resend"), false);
  assert.equal(button.includes("sendDigest"), false);
  assert.match(digest, /if \(cadence === "daily" && !paid && !trial\) continue/);
  assert.match(digest, /if \(cadence === "weekly" && paid && !trial\) continue/);
});

test("the alerts card has Jobs and Companies sheets on the same rules", () => {
  const client = readFileSync(new URL("../app/alerts/AlertsClient.tsx", import.meta.url), "utf8");
  assert.match(client, /role="tablist"/);
  assert.match(client, /label: "Jobs"/);
  assert.match(client, /label: "Companies"/);
  assert.match(client, /Saved companies/);
  assert.match(client, /one email a week, on Tuesday/);
  assert.match(client, /instant alert when one of these companies adds a role/);
  assert.match(client, /Save alert/);
  assert.match(client, /Locations/);
  assert.equal(client.includes("free instant"), false);
  assert.match(client, /1 to 3 companies/);
});

test("a failed company table keeps the heart and a free account does not get instant mail", () => {
  const route = readFileSync(new URL("../app/api/saved-companies/route.ts", import.meta.url), "utf8");
  const button = readFileSync(new URL("../components/SaveCompanyButton.tsx", import.meta.url), "utf8");
  assert.match(route, /FREE_SAVED_COMPANIES/);
  assert.match(route, /stored: false/);
  assert.match(route, /upgrade: true/);
  assert.match(button, /stored === false/);
  assert.match(button, /router\.push\("\/upgrade"\)/);
  assert.equal(route.includes("sendDigest"), false);
});

test("company cards and the company page show the heart", () => {
  const list = readFileSync(new URL("../app/companies/CompaniesClient.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/companies/[slug]/page.tsx", import.meta.url), "utf8");
  assert.match(list, /SaveCompanyButton/);
  assert.match(list, /slug=\{c\.slug\}/);
  assert.match(page, /SaveCompanyButton/);
  assert.match(page, /slug=\{slug\}/);
  assert.match(page, /slug=\{item\.slug\}/);
});
