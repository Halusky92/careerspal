import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const account = readFileSync(new URL("../app/account/page.tsx", import.meta.url), "utf8");
const companies = readFileSync(new URL("../app/companies/CompaniesClient.tsx", import.meta.url), "utf8");
const navbar = readFileSync(new URL("../components/Navbar.tsx", import.meta.url), "utf8");
const cards = readFileSync(new URL("../components/PremiumPlanChoices.tsx", import.meta.url), "utf8");
const profile = readFileSync(new URL("../app/p/[token]/page.tsx", import.meta.url), "utf8");
const people = readFileSync(new URL("../app/api/people/[token]/route.ts", import.meta.url), "utf8");

test("the account page lists the four Premium lines with a mint lift", () => {
  for (const line of [
    "Every salary is open",
    "An instant email when a new role matches",
    "Save and follow companies",
    "Visible to employers",
  ]) {
    assert.match(account, new RegExp(line));
  }
  assert.match(account, /border-\[#0D9488\]/);
  assert.match(account, /0_0_0_1px_#0F766E/);
  assert.match(account, /font-medium text-\[#231F33\]/);
  assert.match(account, /A free account gets one email on Tuesday/);
  assert.equal(account.includes("Account type"), false);
  assert.equal(account.includes("Change it with the +"), false);
  assert.equal(account.includes("Download my data"), false);
  assert.match(account, /PDF or Word\. 5 MB max\./);
  assert.match(account, /id: "jobs"/);
  assert.match(account, /id: "companies"/);
  assert.match(account, /account-alert-tab-\$\{item\.id\}/);
  assert.match(account, /mx-auto w-full max-w-\[860px\]/);
  assert.equal(account.includes("max-w-xl"), false);
  assert.match(account, /premiumPriceSentence/);
  assert.match(account, /keeps the price of its current subscription/);
  assert.equal(account.includes("Loading profile"), false);
  assert.equal(existsSync(new URL("../app/account/loading.tsx", import.meta.url)), false);
});

test("company sort matches the jobs controls and membership cards use the yearly mint", () => {
  assert.match(companies, /value="favorites">Favorites/);
  assert.match(companies, /Saved \(\$\{savedCount\}\)/);
  assert.match(companies, /h-9 rounded-md border border-white\/20 bg-\[#191629\]/);
  assert.match(navbar, /profile\.hasPostedJob && profile\.role !== "admin"/);
  assert.match(navbar, /My listings/);
  assert.match(cards, /yearly \? "cp-premium-year" : "cp-premium-month"/);
  const cardLayout = cards.slice(cards.indexOf('if (layout === "cards")'), cards.indexOf('if (layout === "offer")'));
  assert.match(cardLayout, /Save \{savePercent\}%/);
  assert.match(cardLayout, /plan.billed|billed annually/);
  assert.match(cardLayout, /\/ month/);
  assert.match(cardLayout, /Upgrade for \$\{formatPremiumUsd\(pickedPlan\.amount\)\}/);
  assert.equal(cardLayout.includes("per year"), false);
  assert.equal(cardLayout.includes("Continue "), false);
});

test("a public profile offers the résumé download and does not publish the file URL", () => {
  assert.match(profile, /Download résumé/);
  assert.match(profile, /\/resume/);
  assert.match(profile, /authFetch/);
  assert.equal(people.includes("file.url"), false);
  assert.equal(people.includes(".select(\"url\")"), false);
  assert.match(people, /resumeName/);
});
