import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  companyAlertAccountLine,
  companyFollowAllowed,
  companyFollowPitch,
  companySaveIntent,
  companiesFromAlertPicks,
  isCompanySlug,
  nextSavedCompanies,
  parseAlertCompanySlugs,
  savedCompaniesFromAccount,
  serializeAlertCompanySlugs,
} from "./savedCompanies";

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
  const button = readFileSync(new URL("../components/SaveCompanyButton.tsx", import.meta.url), "utf8");
  assert.match(client, /role="tablist"/);
  assert.match(client, /label: "Jobs"/);
  assert.match(client, /label: "Companies"/);
  assert.match(client, /Saved companies/);
  assert.match(client, /useSavedCompanies/);
  assert.equal(client.includes("These alerts follow this account"), false);
  assert.equal(client.includes("PremiumPlanChoices"), false);
  assert.match(client, /Your favorite companies/);
  assert.match(client, /href=\{!premium && savedCompanies.length >= FREE_SAVED_COMPANIES \? "\/upgrade\?feature=alerts" : "\/companies"\}/);
  assert.match(client, /href="\/upgrade\?feature=alerts"/);
  assert.equal(client.includes("Upgrade for"), false);
  assert.match(client, /Following/);
  assert.match(client, /Remove/);
  assert.match(button, /savedCompaniesFromAccount/);
  assert.match(client, /Free: follow up to 3 companies, weekly alerts\./);
  assert.match(client, /Premium: unlimited companies, instant alerts\./);
  assert.match(client, /Instant alerts for new matches/);
  const pitch = companyFollowPitch();
  assert.match(pitch, /save 1 to 3 companies/);
  assert.match(pitch, /one Tuesday email/);
  assert.match(pitch, /no cap/);
  assert.match(pitch, /gets that news instantly/);
  assert.match(pitch, /Instant stops when the membership ends/);
  assert.match(pitch, /\$11\.99 a month or \$74\.99 a year/);
  assert.equal(pitch.toLowerCase().includes("free instant"), false);
  const account = readFileSync(new URL("../app/account/page.tsx", import.meta.url), "utf8");
  assert.match(account, /companyFollowPitch/);
  assert.match(
    account,
    /rounded-xl border border-\[#514A68\] bg-\[#302B46\] px-4 py-3 text-sm font-semibold leading-6 text-\[#E2DFEB\]/,
  );
  assert.equal(account.includes("bg-[#E7F6F2]"), false);
  assert.match(client, /Save alert/);
  assert.match(client, /Location/);
  assert.match(client, /Create my free job alert/);
  assert.match(client, /Start following companies/);
  assert.match(client, /AlertCompanySearch/);
  const picker = readFileSync(new URL("../components/AlertCompanySearch.tsx", import.meta.url), "utf8");
  assert.match(picker, /Search companies/);
  assert.equal(client.includes("Create an account"), false);
  assert.equal(client.includes("overflow-y-auto"), false);
  assert.equal(client.includes("absolute inset-0"), false);
  assert.match(client, /className="grid"/);
  const page = readFileSync(new URL("../app/alerts/page.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const places = readFileSync(new URL("../components/AlertPlacePicker.tsx", import.meta.url), "utf8");
  assert.equal(page.includes("overflow-y-auto"), false);
  assert.equal(page.includes("lg:overflow-hidden"), false);
  assert.equal(page.includes("lg:h-[calc(100dvh"), false);
  assert.match(page, /lg:min-h-\[calc\(100dvh-3\.5rem-1px\)\]/);
  assert.equal(css.includes("data-alerts-fit"), false);
  assert.match(places, /overflow-y-auto/);
  assert.equal(client.includes("free instant"), false);
  const free = companyAlertAccountLine(false);
  const paid = companyAlertAccountLine(true);
  assert.match(free, /1 to 3 companies/);
  assert.match(free, /one email a week, on Tuesday/);
  assert.match(free, /\$11\.99 a month or \$74\.99 a year/);
  assert.match(free, /instant alert when one of these companies adds a role/);
  assert.match(free, /Those alerts stop when the membership ends/);
  assert.match(paid, /follows with no cap/);
  assert.match(paid, /sends an instant alert when one of these companies adds a role/);
  assert.match(paid, /Those alerts stop when the membership ends/);
  assert.equal(paid.includes("$"), false);
});

test("a missing company table and the heart share one saved set", () => {
  const device = [{ slug: "wing", name: "Wing" }];
  assert.deepEqual(
    savedCompaniesFromAccount({ savedCompanies: [], storage: "missing" }, () => device),
    { companies: device, source: "device" },
  );
  assert.deepEqual(
    savedCompaniesFromAccount({ savedCompanies: [{ slug: "Wing", name: "Wing" }] }, () => device),
    { companies: [{ slug: "wing", name: "Wing" }], source: "account" },
  );
  assert.deepEqual(nextSavedCompanies(device, "other", "Other", true), [
    { slug: "other", name: "Other" },
    { slug: "wing", name: "Wing" },
  ]);
  assert.deepEqual(nextSavedCompanies(device, "wing", "Wing", false), []);
});

test("a failed company table keeps the heart and a free account does not get instant mail", () => {
  const route = readFileSync(new URL("../app/api/saved-companies/route.ts", import.meta.url), "utf8");
  const button = readFileSync(new URL("../components/SaveCompanyButton.tsx", import.meta.url), "utf8");
  assert.match(route, /FREE_SAVED_COMPANIES/);
  assert.match(route, /stored: false/);
  assert.match(route, /upgrade: true/);
  assert.match(button, /stored === false/);
  assert.match(button, /router\.push\("\/upgrade\?feature=alerts"\)/);
  assert.equal(route.includes("sendDigest"), false);
});

test("guest company picks stay on the alerts URL and stop at the free cap", () => {
  assert.deepEqual(parseAlertCompanySlugs("Wing, acme-ops, wing, not a slug"), ["wing", "acme-ops"]);
  assert.equal(serializeAlertCompanySlugs(["Wing", "acme-ops", "other", "fourth"]), "wing,acme-ops,other");
  assert.deepEqual(
    companiesFromAlertPicks(["wing"], [{ slug: "wing", name: "Wing" }]),
    [{ slug: "wing", name: "Wing" }],
  );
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
