import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideApplyAccess } from "./applyAccess";
import { resolveBoardTier } from "./boardAccess";
import {
  boardCheckoutMayGrantPremium,
  boardCheckoutPaymentPaid,
  premiumProfilePatch,
} from "./stripeBoardPremium";
import { welcomeCheckoutState } from "./welcomeCheckout";

const periodEnd = 1_800_000_000;
const untilIso = new Date(periodEnd * 1000).toISOString();

function applyKind(input: { signedIn?: boolean; role?: string | null; premiumUntil?: string | null }) {
  const tier = resolveBoardTier(input);
  return decideApplyAccess({ found: true, status: "published", tier, applyReady: true }).kind;
}

test("anonymous, free, Premium, employer, and admin keep their Apply gates", () => {
  assert.equal(resolveBoardTier({ signedIn: false }), "guest");
  assert.equal(applyKind({ signedIn: false }), "signup");

  assert.equal(resolveBoardTier({ signedIn: true, role: "candidate" }), "registered");
  assert.equal(applyKind({ signedIn: true, role: "candidate" }), "plan");

  assert.equal(resolveBoardTier({ signedIn: true, role: "employer" }), "registered");
  assert.equal(applyKind({ signedIn: true, role: "employer" }), "plan");

  assert.equal(
    resolveBoardTier({ signedIn: true, role: "candidate", premiumUntil: "2099-01-01T00:00:00.000Z" }),
    "paid",
  );
  assert.equal(applyKind({ signedIn: true, role: "candidate", premiumUntil: "2099-01-01T00:00:00.000Z" }), "redirect");

  assert.equal(resolveBoardTier({ signedIn: true, role: "admin" }), "paid");
  assert.equal(applyKind({ signedIn: true, role: "admin" }), "redirect");
});

test("unpaid, processing, and failed Checkout do not open Premium for any buyer role", () => {
  const unpaidStates = [
    { paymentStatus: "unpaid", subscriptionStatus: "incomplete" },
    { paymentStatus: "unpaid", subscriptionStatus: "active" },
    { paymentStatus: "processing", subscriptionStatus: "incomplete" },
    { paymentStatus: "failed", subscriptionStatus: "incomplete" },
    { paymentStatus: "unpaid", subscriptionStatus: "past_due" },
  ];
  for (const state of unpaidStates) {
    assert.equal(boardCheckoutPaymentPaid(state.paymentStatus), false, state.paymentStatus);
    assert.equal(boardCheckoutMayGrantPremium(state), false, `${state.paymentStatus}/${state.subscriptionStatus}`);
  }

  const unpaidPatch = premiumProfilePatch({
    subscription: { id: "sub_unpaid", status: "incomplete", customer: "cus_test", current_period_end: periodEnd },
  });
  assert.equal(unpaidPatch.board_premium_until, null);
  assert.equal(resolveBoardTier({ signedIn: true, role: "candidate", premiumUntil: unpaidPatch.board_premium_until }), "registered");
  assert.equal(resolveBoardTier({ signedIn: true, role: "employer", premiumUntil: unpaidPatch.board_premium_until }), "registered");
  assert.equal(applyKind({ signedIn: true, role: "candidate", premiumUntil: unpaidPatch.board_premium_until }), "plan");
  assert.equal(applyKind({ signedIn: true, role: "employer", premiumUntil: unpaidPatch.board_premium_until }), "plan");
  assert.equal(applyKind({ signedIn: false }), "signup");
  assert.equal(applyKind({ signedIn: true, role: "admin" }), "redirect");
});

test("a paid active Checkout can grant Premium, then Apply follows the stored period", () => {
  assert.equal(boardCheckoutMayGrantPremium({ paymentStatus: "paid", subscriptionStatus: "active" }), true);
  const patch = premiumProfilePatch({
    subscription: { id: "sub_paid", status: "active", customer: "cus_test", current_period_end: periodEnd },
    allowExtend: true,
  });
  assert.equal(patch.board_premium_until, untilIso);
  assert.equal(resolveBoardTier({ signedIn: true, premiumUntil: patch.board_premium_until }), "paid");
  assert.equal(applyKind({ signedIn: true, role: "candidate", premiumUntil: patch.board_premium_until }), "redirect");
});

test("welcome stays pending while an async payment is still processing", () => {
  assert.equal(
    welcomeCheckoutState({
      sessionProfileId: "profile-1",
      viewerId: "profile-1",
      purpose: "board_access",
      paid: false,
      processing: true,
      entitled: false,
      returnJobId: "",
    }).state,
    "pending",
  );
  assert.equal(
    welcomeCheckoutState({
      sessionProfileId: "profile-1",
      viewerId: "profile-1",
      purpose: "board_access",
      paid: false,
      entitled: false,
      returnJobId: "",
    }).state,
    "unpaid",
  );
});

test("webhook, session, and welcome no longer treat Checkout complete as paid", () => {
  const webhook = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
  const session = readFileSync(new URL("../app/api/stripe/session/route.ts", import.meta.url), "utf8");
  const welcome = readFileSync(new URL("../app/api/stripe/welcome/route.ts", import.meta.url), "utf8");

  assert.match(webhook, /checkout\.session\.async_payment_succeeded/);
  assert.match(webhook, /boardCheckoutMayGrantPremium/);
  assert.equal(webhook.includes('session.status === "complete"'), false);
  assert.equal(session.includes('session.status === "complete"'), false);
  assert.equal(session.includes('payment_status === "paid" || session.status === "complete"'), false);
  assert.match(session, /boardCheckoutPaymentPaid/);
  assert.match(session, /boardCheckoutMayGrantPremium/);
  assert.equal(welcome.includes('payment_status === "paid" || session.status === "complete"'), false);
  assert.match(welcome, /boardCheckoutWelcomePayment/);
});
