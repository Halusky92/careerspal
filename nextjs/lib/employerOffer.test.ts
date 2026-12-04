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
    assert.equal(source.includes("24 hours"), false);
    assert.equal(source.includes("Premium for"), false);
  }
  assert.equal(hire.includes("On the public board after review."), true);
  assert.equal(pricing.includes("Post → review → the public board."), true);
  assert.equal(pricing.includes("Start pack"), false);
  assert.equal(pricing.includes("PLAN_PRICES.elite"), true);
  assert.equal(post.includes("For the first 24 hours the live card is gold"), false);
  assert.equal(post.includes("This is the card on the public board for all 30 days."), true);
  assert.equal(post.includes("Elite stays above"), false);
  assert.equal(post.includes("Start pack"), false);
  assert.equal(post.includes("PLAN_PRICES.elite"), true);
  assert.equal(terms.includes("A new listing is on Premium for 24 hours"), false);
  assert.equal(terms.includes("then Premium for 24 hours, then the public board"), false);
  assert.equal(terms.includes("After review, the listing is on the public board and available to Google."), true);
  assert.equal(terms.includes("Those roles join the public board after 24 hours."), true);
  assert.equal(about.includes("After review it is on the public board."), true);
  assert.equal(about.includes("A new role stays with Premium for 24 hours, then its page is public."), true);
  assert.equal(email.includes("It is on Premium for the first 24 hours"), false);
  assert.equal(email.includes("It is on the public board."), true);
  assert.equal(page.includes("PLAN_PRICES.elite"), true);
  assert.equal(page.includes('"Elite Managed"'), true);
  assert.equal(page.includes("/pricing"), true);
});
