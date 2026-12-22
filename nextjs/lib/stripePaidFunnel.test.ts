import assert from "node:assert/strict";
import test from "node:test";
import Stripe from "stripe";
import { buildFunnel, uniqueCount } from "./analyticsFunnel";
import { ANALYTICS_METHOD } from "./analyticsMethod";
import { constructStripeEvent } from "./stripeWebhookInbox";

test("a signed Stripe test webhook payload is accepted and a bad signature is rejected", () => {
  const stripe = new Stripe("sk_test_analytics_fixture", { apiVersion: "2026-01-28.clover" });
  const secret = "whsec_analytics_test_secret";
  const payload = JSON.stringify({
    id: "evt_test_premium_1",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_test_premium_1",
        object: "checkout.session",
        metadata: { purpose: "board_access", profileId: "profile_1" },
        payment_status: "paid",
      },
    },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const event = constructStripeEvent({ stripe, payload, signature, secrets: [secret] });
  assert.equal(event.type, "checkout.session.completed");
  assert.equal(event.id, "evt_test_premium_1");
  assert.throws(() =>
    constructStripeEvent({
      stripe,
      payload,
      signature: "t=1,v1=deadbeef",
      secrets: [secret],
    }),
  );
});

test("webhook paid Premium counts once even if the buyer also returns", () => {
  const paid = [
    {
      created_at: "2026-12-22T12:00:00.000Z",
      action: "board_access_paid",
      metadata: { stripeSessionId: "cs_test_premium_1", profileId: "profile_1", method: ANALYTICS_METHOD },
    },
    {
      created_at: "2026-12-22T12:01:00.000Z",
      action: "payment_confirmed",
      metadata: { stripeSessionId: "cs_test_premium_1", profileId: "profile_1", method: ANALYTICS_METHOD },
    },
  ];
  const funnel = buildFunnel({
    visits: [{ created_at: "2026-12-22T11:00:00.000Z", metadata: { visitorKey: "v1", method: ANALYTICS_METHOD } }],
    jobViews: [],
    signupStarted: [],
    signupCompleted: [],
    applyClicks: [],
    checkoutStarted: [{ created_at: "2026-12-22T11:50:00.000Z", metadata: { visitorKey: "v1", method: ANALYTICS_METHOD } }],
    paid,
  });
  assert.equal(funnel.find((row) => row.key === "apply")?.users, 0);
  assert.equal(funnel.find((row) => row.key === "paid")?.users, 1);
  assert.equal(uniqueCount(paid, (log) => String(log.metadata?.stripeSessionId || "")), 1);
});
