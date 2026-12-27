import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { employerStandardPrice, showsStartPackOffer } from "./employerOffer";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a logged-out Start pack stays free until the company is signed in", () => {
  assert.equal(
    employerStandardPrice({ signedIn: false, eligibilityKnown: true, eligible: false, price: 0 }),
    0,
  );
  assert.equal(showsStartPackOffer({ planType: "Standard", price: 0, eligible: false }), true);
  assert.equal(
    employerStandardPrice({ signedIn: false, eligibilityKnown: true, eligible: false, price: 79 }),
    79,
  );
  assert.equal(showsStartPackOffer({ planType: "Standard", price: 79, eligible: false }), false);
});

test("a signed-in company pays Standard after the free listing is used", () => {
  assert.equal(
    employerStandardPrice({ signedIn: true, eligibilityKnown: true, eligible: false, price: 0 }),
    79,
  );
  assert.equal(showsStartPackOffer({ planType: "Standard", price: 79, eligible: false }), false);
  assert.equal(
    employerStandardPrice({ signedIn: true, eligibilityKnown: true, eligible: true, price: 79 }),
    0,
  );
  assert.equal(showsStartPackOffer({ planType: "Standard", price: 79, eligible: true }), true);
});

test("the admin test price and an unknown check are left alone", () => {
  assert.equal(
    employerStandardPrice({ signedIn: true, eligibilityKnown: true, eligible: true, price: 1 }),
    1,
  );
  assert.equal(showsStartPackOffer({ planType: "Standard", price: 1, eligible: true }), false);
  assert.equal(
    employerStandardPrice({ signedIn: true, eligibilityKnown: false, eligible: false, price: 0 }),
    0,
  );
  assert.equal(
    employerStandardPrice({ signedIn: false, eligibilityKnown: false, eligible: false, price: 79 }),
    79,
  );
});

test("employer pages do not promise a 24 hour Premium window or an Elite plan", () => {
  const hire = read("../components/HireTalent.tsx");
  const pricing = read("../components/Pricing.tsx");
  const post = read("../components/PostJob.tsx");
  const terms = read("../components/TermsOfService.tsx");
  const about = read("../components/AboutUs.tsx");
  const email = read("./listingNotify.ts");
  const page = read("../app/post-a-job/page.tsx");

  for (const source of [hire, pricing, post]) {
    assert.equal(source.includes("72 hours"), false);
    assert.equal(source.includes("Premium for"), false);
  }
  assert.equal(hire.includes("Reach the Ops talent you're looking for."), true);
  assert.equal(hire.includes("Post your first job for free"), true);
  assert.equal(hire.split("Post your first job for free").length - 1, 1);
  assert.equal(hire.includes("Candidates apply on your ATS or careers page."), true);
  assert.equal(hire.includes("Listings are reviewed before they are published."), true);
  assert.equal(hire.includes("First listing free. Then Standard"), true);
  assert.equal(hire.includes("or Featured Pro"), true);
  assert.equal(hire.includes("text-teal-300"), true);
  assert.equal(hire.includes("Companies with live roles on the board."), true);
  assert.equal(hire.includes("Not a timed SLA"), false);
  assert.equal(hire.includes("499"), false);
  assert.equal(hire.includes("776"), false);
  const hirePage = read("../app/hire-talent/page.tsx");
  assert.match(hirePage, /loadPublicBoardHeaderStats/);
  assert.match(hirePage, /hireTalentLogos/);
  assert.equal(pricing.includes("Post → review → the public board."), true);
  assert.equal(post.includes("For the first 72 hours the live card is gold"), false);
  assert.equal(post.includes("This is the card on the public board for all 30 days."), true);
  assert.equal(post.includes("Elite stays above"), false);
  assert.equal(post.includes("PLAN_PRICES.elite"), false);
  assert.equal(post.includes('type: "Elite Managed"'), false);
  assert.equal(terms.includes("A new listing is on Premium for 72 hours"), false);
  assert.equal(terms.includes("then Premium for 72 hours, then the public board"), false);
  assert.equal(terms.includes("After review, the listing is on the public board and available to Google."), true);
  assert.equal(terms.includes("72 hours"), false);
  assert.equal(about.includes("A listing is checked before it is published."), true);
  assert.equal(about.includes("72 hours"), false);
  assert.equal(about.includes("A published role is on the public board."), true);
  assert.equal(email.includes("It is on Premium for the first 72 hours"), false);
  assert.equal(email.includes("It is on the public board."), true);
  assert.equal(page.includes("employerStandardPrice"), true);
  assert.equal(page.includes('"Elite Managed"'), true);
  assert.match(pricing, /cp-plan-free/);
  assert.match(pricing, /cp-plan-standard/);
  assert.match(pricing, /cp-plan-pro/);
  assert.match(pricing, /PLAN_PRICES\.startPack/);
  assert.match(pricing, /PLAN_PRICES\.standard/);
  assert.match(pricing, /PLAN_PRICES\.pro/);
  assert.match(pricing, /amount="Free"/);
  assert.match(pricing, /cadence="\/ 1 Standard"/);
  assert.match(pricing, /cadence="\/ 30 days"/);
  assert.match(pricing, /What a listing includes/);
  assert.match(pricing, /Continue with Featured Pro/);
  assert.equal(pricing.includes("MasterClass"), false);
  assert.equal(pricing.includes("money-back"), false);
  const css = read("../app/globals.css");
  const offer = read("../components/OfferLayout.tsx");
  const free = css.slice(css.indexOf(".cp-plan-free"), css.indexOf(".cp-plan-standard"));
  const standard = css.slice(css.indexOf(".cp-plan-standard"), css.indexOf(".cp-plan-pro"));
  const pro = css.slice(css.indexOf(".cp-plan-pro"), css.indexOf(".cp-plan-year"));
  assert.match(free, /background-color: #191629/);
  assert.match(free, /rgba\(13, 148, 136, 0\.42\)/);
  assert.match(free, /0 1px 2px rgba\(25, 22, 41, 0\.28\)/);
  assert.equal(/0 0 16px/.test(free), false);
  assert.equal(/0 0 18px/.test(free), false);
  assert.match(standard, /background-color: #191629/);
  assert.match(standard, /rgba\(13, 148, 136, 0\.42\)/);
  assert.match(standard, /0 1px 2px rgba\(25, 22, 41, 0\.28\)/);
  assert.equal(/0 0 16px/.test(standard), false);
  assert.equal(/0 0 18px/.test(standard), false);
  assert.match(pro, /background-color: #191629/);
  assert.match(pro, /border-color: #0d9488/);
  assert.match(pro, /#0f766e/);
  assert.match(pro, /0 0 16px rgba\(13, 148, 136, 0\.75\)/);
  assert.match(pro, /0 0 42px rgba\(15, 118, 110, 0\.5\)/);
  assert.match(pro, /color: #fff/);
  assert.equal(pro.includes("text-shadow"), false);
  assert.equal(/0 0 18px/.test(pro), false);
  const laser = css.slice(css.indexOf(".cp-premium-year.is-on"), css.indexOf(".cp-premium-fact"));
  assert.match(laser, /\.cp-plan-pro,/);
  assert.match(laser, /\.cp-plan-pro\.is-on/);
  assert.match(laser, /#0d9488/);
  assert.match(laser, /0 0 16px rgba\(13, 148, 136, 0\.75\)/);
  const priceName = css.slice(css.indexOf(".cp-price-name {"), css.indexOf(".cp-price-amount"));
  const priceAmount = css.slice(css.indexOf(".cp-price-amount {"), css.indexOf(".cp-price-cadence"));
  assert.match(priceName, /color:\s*#fff/);
  assert.match(priceAmount, /color:\s*#fff/);
  assert.equal(priceName.includes("text-shadow"), false);
  assert.equal(priceAmount.includes("text-shadow"), false);
  assert.match(offer, /cp-premium-fact/);
  assert.match(offer, /text-sm font-semibold text-white/);
  assert.match(pricing, /cp-price-card/);
  assert.match(pricing, /cp-price-name/);
  assert.match(pricing, /cp-price-amount/);
  assert.match(pricing, /min-h-44/);
  const plans = read("./plans.ts");
  assert.match(plans, /standard: 79/);
  assert.match(plans, /pro: 149/);
  assert.match(plans, /startPack: 0/);
});
