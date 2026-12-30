import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { premiumApplyRoleFromJob, premiumFeatureReturnPath, premiumJobId, premiumUpgradePath } from "./premiumApplyJob";

test("candidate Premium is a dark two-card offer with the real prices and facts", () => {
  const page = readFileSync(new URL("../app/upgrade/page.tsx", import.meta.url), "utf8");
  const intro = readFileSync(new URL("../components/PremiumSalesIntro.tsx", import.meta.url), "utf8");
  const benefits = readFileSync(new URL("../components/PremiumSalesBenefits.tsx", import.meta.url), "utf8");
  const compare = readFileSync(new URL("../components/PremiumPlanCompare.tsx", import.meta.url), "utf8");
  const facts = readFileSync(new URL("../components/PremiumFacts.tsx", import.meta.url), "utf8");
  const choices = readFileSync(new URL("../components/PremiumPlanChoices.tsx", import.meta.url), "utf8");
  const offer = choices.slice(choices.indexOf('if (layout === "offer")'), choices.indexOf('if (layout === "upgrade")'));
  const upgradeOffer = choices.slice(choices.indexOf('if (layout === "upgrade")'), choices.indexOf("const Root = inline"));
  assert.match(intro, /Find better roles\. Apply sooner\./);
  assert.match(intro, /Get instant alerts and personalized job matches\. Spend less time searching\./);
  assert.match(page, /Your next career move starts with instant alerts and Apply\./);
  assert.match(page, /Get instant alerts and apply directly\./);
  assert.match(page, /<PremiumSalesIntro/);
  assert.match(page, /faces/);
  assert.match(page, /<PremiumSalesBenefits/);
  assert.match(page, /<PremiumPlanCompare/);
  assert.match(page, /<PremiumApplyRoleFromUrl/);
  assert.match(page, /<PremiumFeatureContext/);
  assert.match(page, /loadPremiumApplyRole/);
  assert.match(page, /cp-premium-title|PremiumSalesIntro/);
  assert.equal(page.includes("Steadily more popular with candidates"), false);
  assert.equal(intro.includes("Steadily more popular with candidates"), false);
  assert.equal(/\d[\d,]*\+/.test(page), false);
  assert.equal(/\d[\d,]*\+/.test(intro), false);
  assert.equal(/loved by/i.test(page), false);
  assert.equal(/loved by/i.test(intro), false);
  assert.match(page, /<PremiumFacts/);
  assert.match(intro, /\/upgrade-faces\/woman-glasses\.jpg/);
  assert.match(intro, /\/upgrade-faces\/woman\.jpg/);
  assert.match(intro, /\/upgrade-faces\/man\.jpg/);
  assert.match(intro, /\/upgrade-faces\/woman-blonde-glasses\.jpg/);
  assert.match(intro, /22c55e/);
  assert.equal(page.includes("ahead of everyone else"), false);
  assert.equal(page.includes("Discover relevant Ops roles earlier"), false);
  assert.equal(/48-hour early access/i.test(page), false);
  assert.equal(/48-hour early access/i.test(benefits), false);
  assert.equal(/AI Career Compass/i.test(page), false);
  assert.equal(/AI Career Compass/i.test(benefits), false);
  assert.match(benefits, /Instant alerts/);
  assert.match(benefits, /Never miss a relevant opening/);
  assert.match(benefits, /Direct applications/);
  assert.match(benefits, /Apply directly on company career pages/);
  assert.match(benefits, /Unlimited company tracking/);
  assert.match(benefits, /Saved searches/);
  assert.match(benefits, /#C4B5FD/);
  assert.equal(benefits.includes("With an upgrade, Apply opens"), false);
  assert.equal(/AI matching/i.test(benefits), false);
  assert.equal(/AI matching/i.test(intro), false);
  assert.match(compare, /Free and Premium/);
  assert.match(compare, />Feature</);
  assert.match(compare, /Browse jobs/);
  assert.match(compare, /Published salaries/);
  assert.match(compare, /Advanced filtering/);
  assert.match(compare, /Career Compass/);
  assert.match(compare, /Saved search/);
  assert.match(compare, /\{ feature: "Saved search", free: "1", premium: "2" \}/);
  assert.match(compare, /Email alerts/);
  assert.match(compare, /Every Tuesday/);
  assert.match(compare, /Follow companies/);
  assert.match(compare, /Up to 3/);
  assert.match(compare, /Unlimited/);
  assert.match(compare, /Alerts from followed companies/);
  assert.match(compare, /Weekly/);
  assert.match(compare, /Instant/);
  assert.match(compare, /Unlock Apply/);
  assert.match(compare, /premiumPrice = "\$11\.99\/month"/);
  assert.match(compare, /\$0/);
  assert.match(compare, /aria-label="Yes"/);
  assert.match(compare, /✓/);
  assert.match(compare, /rgba\(13,\s*148,\s*136,\s*0\.16\)/);
  assert.match(compare, /rgba\(13,\s*148,\s*136,\s*0\.12\)/);
  assert.match(compare, /Free for everyone/);
  assert.match(compare, /Operations niche/);
  assert.match(compare, /pay the employer included/);
  assert.match(compare, /reviewed before it goes on the public board/);
  assert.equal(compare.includes("With an upgrade, Apply opens"), false);
  assert.equal(/AI matching/i.test(compare), false);
  assert.match(choices, /compact && layout === "offer" \? "year" : layout === "pass" \|\| layout === "offer" \|\| layout === "upgrade" \? "month" : "year"/);
  assert.match(facts, /The board stays open/);
  assert.match(facts, /The board lists Operations roles worldwide/);
  assert.match(facts, /Every live role stays on the board/);
  assert.match(facts, /The board is open to everyone/);
  assert.equal(/convert/i.test(facts), false);
  assert.match(facts, /Your membership/);
  assert.match(facts, /One saved search, and an email after each search/);
  assert.equal(/more than one saved search/i.test(facts), false);
  assert.match(facts, /Instant alerts from saved filters go out until the membership ends/);
  assert.match(facts, /Apply is on the company site/);
  assert.match(facts, /With an upgrade, Apply opens/);
  assert.equal(facts.includes("Apply stays the company link"), false);
  assert.match(facts, /You buy Premium for \$\{monthly\} a month or \$\{yearly\} a year/);
  assert.match(facts, /The price is in US dollars/);
  assert.equal(/paid/i.test(facts), false);
  assert.equal(/with Premium/.test(facts), false);
  assert.equal(facts.includes("Apply is open"), false);
  assert.equal(facts.includes("Apply stays open"), false);
  assert.equal(facts.includes("An upgrade opens the company application"), false);
  assert.equal(facts.includes("More interviews, faster"), false);
  assert.equal(facts.includes("Most members hear back"), false);
  assert.equal(facts.includes("One Tuesday email"), false);
  const titles = [...facts.matchAll(/title: "([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(titles, ["Your membership", "The board stays open"]);
  assert.match(facts, /One saved search, and an email after each search/);
  assert.equal(/more than one saved search/i.test(facts), false);
  assert.equal(/refund/i.test(facts), false);
  assert.match(page, /What does Premium cost\?/);
  assert.match(page, /You buy Premium for \$\{monthly\} a month or \$\{yearly\} a year/);
  assert.match(page, /Where is Apply\?/);
  assert.match(page, /Apply is on the company site\. With an upgrade, Apply opens/);
  assert.equal(page.includes("The company application opens"), false);
  assert.equal(page.includes("Apply stays the company link"), false);
  assert.equal(page.includes("What does Apply cost?"), false);
  assert.equal(page.includes("once Premium is paid"), false);
  assert.equal(page.includes("Apply is paid"), false);
  assert.equal(page.includes("and open all"), false);
  assert.match(page, /instant matches from saved filters/);
  assert.match(page, /until the membership ends/);
  assert.match(page, /You can save one search/);
  assert.equal(/more than one search/i.test(page), false);
  assert.equal(/refund/i.test(page), false);
  assert.equal(/money-back/i.test(page), false);
  assert.match(offer, /cp-premium-year/);
  assert.match(offer, /cp-premium-month/);
  assert.equal(offer.includes("cp-plan-free"), false);
  assert.equal(offer.includes("outline-white"), false);
  assert.match(offer, /Cancel any time/);
  assert.match(offer, /Secure payment with Stripe/);
  assert.equal(/refund/i.test(offer), false);
  assert.match(choices, /amount: BOARD_PREMIUM_PRICE/);
  assert.match(choices, /amount: BOARD_PREMIUM_YEARLY_PRICE/);
  assert.match(offer, /premiumYearlyMonthlyEquivalent\(yearlyAmount\)/);
  assert.equal(offer.includes("premiumMonthlyYearTotal"), false);
  assert.match(offer, /billed annually/);
  assert.match(offer, /Save \{savePercent\}%/);
  assert.equal(offer.includes("premiumYearlySavings"), false);
  assert.equal(offer.includes("per year"), false);
  assert.match(offer, /\/ month/);
  assert.match(offer, /Upgrade for \$\{formatPremiumUsd\(pickedPlan\.amount\)\}/);
  assert.match(offer, /compact \? `Upgrade for \$\{formatPremiumUsd\(pickedPlan\.amount\)\}\/\$\{pickedPlan\.cadence\}`/);
  assert.match(choices, /Billed monthly\./);
  assert.equal(offer.includes("and open all"), false);
  assert.equal(offer.includes("Continue ·"), false);
  assert.match(choices, /Upgrade for \$\{formatPremiumUsd\(plan\.amount\)\}/);
  assert.equal(choices.includes("and open all"), false);
  assert.match(upgradeOffer, /Best value · Save \{savePercent\}%/);
  assert.match(upgradeOffer, /billed annually/);
  assert.match(upgradeOffer, /Unlock Premium – \$\{formatPremiumUsd\(pickedPlan.amount\)\}\/month/);
  assert.match(upgradeOffer, /Unlock Premium – \$\{formatPremiumUsd\(pickedPlan.amount\)\}\/year/);
  assert.match(upgradeOffer, /Cancel any time/);
  assert.match(upgradeOffer, /Secure payment with Stripe/);
  assert.match(upgradeOffer, /#C4B5FD/);
  assert.match(page, /layout="upgrade"/);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const title = css.slice(css.indexOf(".cp-premium-title {"), css.indexOf(".cp-price-name"));
  assert.match(title, /color:\s*#fff/);
  assert.equal(title.includes("background-clip"), false);
  assert.equal(title.includes("drop-shadow"), false);
  assert.equal(/-webkit-text-fill-color:\s*transparent/.test(title), false);
  assert.match(title, /rgba\(13,\s*148,\s*136/);
  assert.match(title, /rgba\(15,\s*118,\s*110/);
  assert.match(title, /clamp\(2rem,\s*4\.4vw,\s*2\.875rem\)/);
  assert.match(css, /\[data-compass-fit\] \.cp-onboard-copy h1\.cp-premium-title \{\s*font-size:\s*clamp\(2rem,\s*4\.4vw,\s*2\.875rem\)/);
  const year = css.slice(css.indexOf(".cp-premium-year.is-on"), css.indexOf(".cp-premium-fact"));
  assert.match(year, /\.cp-premium-month\.is-on/);
  assert.equal(year.includes(".cp-premium-year,"), false);
  assert.match(year, /#0d9488/);
  assert.match(year, /#0f766e/);
  assert.match(year, /box-shadow:/);
  assert.match(css, /\.cp-upgrade-plan\.is-on/);
  assert.match(css, /#2dd4bf/);
  assert.match(css, /\.cp-upgrade-benefit/);
});

test("an Apply jobId keeps the published role, company, and stored pay", () => {
  assert.equal(premiumJobId("07c1e26f-341c-4d82-bc26-59de2fe03d9a"), "07c1e26f-341c-4d82-bc26-59de2fe03d9a");
  assert.equal(premiumJobId("not a job"), "");
  assert.equal(premiumUpgradePath("job_1"), "/upgrade?jobId=job_1&feature=apply");
  assert.equal(premiumUpgradePath("", "alerts"), "/upgrade?feature=alerts");
  const role = premiumApplyRoleFromJob({
    id: "job_1",
    title: "Order Operations Analyst",
    company: "Juniper Square",
    salary: "USD 73000–82800 a year",
    status: "published",
    category: "Operations",
  } as never);
  assert.equal(role?.title, "Order Operations Analyst");
  assert.equal(role?.company, "Juniper Square");
  assert.equal(role?.pay, "$73k–$83k a year");
  const missingPay = premiumApplyRoleFromJob({
    id: "job_2",
    title: "Operations Manager",
    company: "Example",
    salary: "",
    status: "published",
    category: "Operations",
  } as never);
  assert.equal(missingPay?.pay, null);
  assert.equal(premiumFeatureReturnPath("alerts"), "/alerts");
  assert.equal(premiumFeatureReturnPath("matching"), "/onboard/matches");
  assert.equal(premiumFeatureReturnPath("search"), "/jobs");
  assert.equal(premiumFeatureReturnPath("apply", "/jobs/order-operations-analyst--job_1"), "/jobs/order-operations-analyst--job_1");
  const live = premiumApplyRoleFromJob({
    id: "07c1e26f-341c-4d82-bc26-59de2fe03d9a",
    title: "Order Operations Analyst",
    company: "Juniper Square",
    salary: "USD 73000–82800 a year",
    status: "published",
    category: "Operations",
  } as never);
  assert.equal(live?.title, "Order Operations Analyst");
  assert.equal(live?.company, "Juniper Square");
  assert.equal(live?.pay, "$73k–$83k a year");
  const loader = readFileSync(new URL("../components/PremiumApplyRoleFromUrl.tsx", import.meta.url), "utf8");
  assert.match(loader, /\/api\/jobs\/\$\{encodeURIComponent\(jobId\)\}/);
  assert.equal(loader.includes("https://www.careerspal.com/api/jobs"), false);
});
