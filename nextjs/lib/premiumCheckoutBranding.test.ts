import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  PREMIUM_CHECKOUT_CARD_COLOR,
  PREMIUM_CHECKOUT_NAME,
  PREMIUM_CHECKOUT_SUMMARY_COLOR,
  premiumCheckoutBranding,
} from "./premiumCheckoutBranding";

const read = (path: string) => readFileSync(path, "utf8");

test("premium checkout branding names CareersPal on the dark summary side", () => {
  const branding = premiumCheckoutBranding();
  assert.equal(branding.display_name, "CareersPal");
  assert.equal(branding.display_name, PREMIUM_CHECKOUT_NAME);
  assert.equal(branding.background_color, "#1D1935");
  assert.equal(branding.background_color, PREMIUM_CHECKOUT_SUMMARY_COLOR);
  assert.equal(branding.icon.type, "url");
  assert.equal(branding.icon.url, "https://www.careerspal.com/logo.png");
  assert.equal("logo" in branding, false);
  assert.equal("button_color" in branding, false);
  assert.equal(JSON.stringify(branding).includes(PREMIUM_CHECKOUT_CARD_COLOR), false);
});

test("the payment-panel color is the job card fill from CSS, and Checkout is not asked for it", () => {
  const css = read("app/globals.css");
  const card = css.match(
    /\.cp-job-card,\s*\n\.cp-dark-board \.cp-job-card \{\s*\n\s*background-color: (#[0-9A-Fa-f]{6});/,
  );
  assert.ok(card, "job card fill missing from globals.css");
  assert.equal(PREMIUM_CHECKOUT_CARD_COLOR, card[1]);
  assert.notEqual(PREMIUM_CHECKOUT_CARD_COLOR.toLowerCase(), "#ffffff");
  assert.notEqual(PREMIUM_CHECKOUT_CARD_COLOR.toLowerCase(), "#fff");
});

test("the Premium session keeps prices, card wallets, and the alert line, and only that session is branded", () => {
  const source = read("app/api/stripe/checkout/route.ts");
  const premiumStart = source.indexOf('body.purpose === "board_access"');
  const employerStart = source.indexOf("if (!body?.jobId)");
  assert.ok(premiumStart > 0 && employerStart > premiumStart);
  const premium = source.slice(premiumStart, employerStart);
  const employer = source.slice(employerStart);
  assert.match(premium, /branding_settings: premiumCheckoutBranding\(\)/);
  assert.match(premium, /Instant alerts while Premium is active\. A free account keeps the Tuesday email\./);
  assert.match(premium, /payment_method_types: \["card"\]/);
  assert.equal(premium.includes("appearance"), false);
  assert.equal(premium.includes(PREMIUM_CHECKOUT_CARD_COLOR), false);
  assert.equal(premium.includes("unit_amount"), true);
  assert.match(premium, /premiumLiveCheckoutAllowsInlinePrice\(premiumKey\)/);
  assert.match(premium, /Premium checkout is not configured\./);
  assert.ok(premium.indexOf("Premium checkout is not configured.") < premium.indexOf("price_data"));
  assert.equal(employer.includes("premiumCheckoutBranding"), false);
  assert.equal(employer.includes("branding_settings"), false);
  assert.match(employer, /payment_method_types: \["card"\]/);
});
