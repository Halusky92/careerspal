import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { companyFollowPitch, companySaveIntent, FREE_COMPANY_SAVE_LIMIT, isCompanySlug } from "./savedCompanies";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "./boardAccess";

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

test("a free account cannot save a fourth company", () => {
  assert.equal(FREE_COMPANY_SAVE_LIMIT, 3);
  assert.deepEqual(
    companySaveIntent({ signedIn: true, slug: "fourth", saved: false, returnTo: "/companies", paid: false, savedCount: 3 }),
    { kind: "upgrade", href: "/upgrade" },
  );
  assert.deepEqual(
    companySaveIntent({ signedIn: true, slug: "third", saved: false, returnTo: "/companies", paid: false, savedCount: 2 }),
    { kind: "persist", method: "POST", slug: "third" },
  );
  assert.deepEqual(
    companySaveIntent({ signedIn: true, slug: "acme", saved: true, returnTo: "/companies/acme", paid: false, savedCount: 3 }),
    { kind: "persist", method: "DELETE", slug: "acme" },
  );
  assert.equal(
    companySaveIntent({ signedIn: true, slug: "ninth", saved: false, returnTo: "/companies", paid: true, savedCount: 9 }).kind,
    "persist",
  );
  assert.equal(
    companySaveIntent({ signedIn: false, slug: "acme", saved: false, returnTo: "/companies", paid: false, savedCount: 3 }).kind,
    "sign-in",
  );
  const route = readFileSync(new URL("../app/api/saved-companies/route.ts", import.meta.url), "utf8");
  const button = readFileSync(new URL("../components/SaveCompanyButton.tsx", import.meta.url), "utf8");
  assert.match(route, /company_limit/);
  assert.match(route, /FREE_COMPANY_SAVE_LIMIT/);
  assert.match(button, /kind === "upgrade"/);
  assert.match(button, /\/upgrade/);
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
  assert.match(client, /companyFollowPitch/);
  assert.match(client, /one email a week, on Tuesday/);
  assert.match(client, /instant matches from these saved filters/);
  assert.equal(client.includes("instant alert when one of these companies adds a role"), false);
  const pitch = companyFollowPitch(formatPremiumUsd(BOARD_PREMIUM_PRICE), formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE));
  assert.match(pitch, /save 1 to 3 companies/);
  assert.match(pitch, /one Tuesday email/);
  assert.match(pitch, /no cap/);
  assert.match(pitch, /gets that news instantly/);
  assert.match(pitch, /Instant stops when the membership ends/);
  assert.match(pitch, /\$11\.99/);
  assert.match(pitch, /\$74\.99/);
  assert.equal(pitch.toLowerCase().includes("free instant"), false);
  const account = readFileSync(new URL("../app/account/page.tsx", import.meta.url), "utf8");
  assert.match(account, /Followed companies/);
  assert.match(account, /companyFollowPitch/);
  assert.match(client, /Save alert/);
  assert.match(client, /Locations/);
  assert.equal(client.includes("free instant"), false);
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
