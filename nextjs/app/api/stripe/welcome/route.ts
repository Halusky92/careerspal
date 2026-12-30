import { NextResponse } from "next/server";
import Stripe from "stripe";
import { stripeKeyForCheckoutSession } from "../../../../lib/boardAccess";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { boardCheckoutWelcomePayment } from "../../../../lib/stripeBoardPremium";
import { premiumEntitledNow, welcomeCheckoutState } from "../../../../lib/welcomeCheckout";

export const runtime = "nodejs";

/** Confirms a board checkout for the signed-in account. It does not grant Premium. */
export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile || !supabaseAdmin) {
    return NextResponse.json({ state: "signed_out" }, { status: 401 });
  }
  const sessionId = new URL(request.url).searchParams.get("session_id") || "";
  if (!sessionId.startsWith("cs_")) {
    return NextResponse.json({ state: "missing" }, { status: 400 });
  }
  const stripeKey = stripeKeyForCheckoutSession(sessionId);
  if (!stripeKey) {
    return NextResponse.json({ state: "missing" }, { status: 500 });
  }

  const stripe = new Stripe(stripeKey, { apiVersion: "2026-01-28.clover" });
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return NextResponse.json({ state: "missing" }, { status: 404 });
  }

  const billing = await supabaseAdmin
    .from("profiles")
    .select("board_premium_until,stripe_subscription_status")
    .eq("id", auth.profile.id)
    .maybeSingle();
  const row = billing.data as { board_premium_until?: string | null; stripe_subscription_status?: string | null } | null;
  const checkoutPayment = boardCheckoutWelcomePayment({
    paymentStatus: session.payment_status,
    sessionStatus: session.status,
  });
  const result = welcomeCheckoutState({
    sessionProfileId: session.metadata?.profileId || "",
    viewerId: auth.profile.id,
    purpose: session.metadata?.purpose || "",
    paid: checkoutPayment.paid,
    processing: checkoutPayment.processing,
    entitled: premiumEntitledNow({
      premiumUntil: row?.board_premium_until,
      subscriptionStatus: row?.stripe_subscription_status,
    }),
    returnJobId: typeof session.metadata?.returnJobId === "string" ? session.metadata.returnJobId : "",
  });
  const status = result.state === "foreign" ? 403 : result.state === "missing" ? 404 : 200;
  return NextResponse.json(result, { status });
}
