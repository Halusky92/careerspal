import { NextResponse } from "next/server";
import Stripe from "stripe";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { checkRateLimit } from "../../../../lib/rateLimit";
import { admitListingAi } from "../../../../lib/usageLimit";
import { canRenewUnpublished, RENEW_PLAN_NAME } from "../../../../lib/jobs/unpublishedRetention";
import { getPublicSiteUrl } from "../../../../lib/alerts/siteUrl";
import { screenListingForBoard } from "../../../../lib/jobs/autoReviewListing";
import { verifyScreenPass } from "../../../../lib/jobs/screenPass";
import { canUseAdminTestPlan } from "../../../../lib/adminTestPlan";
import { invalidatePublicBoardIfCatalogMoved } from "../../../../lib/publicBoardInvalidation";
import {
  premiumCheckoutAmount,
  premiumCheckoutOpen,
  premiumIntervalFromBody,
  premiumIntroCouponForInterval,
  premiumLiveBuyerAllowed,
  premiumLiveCheckoutAllowsInlinePrice,
  premiumPriceIdForInterval,
  premiumPriceIsCurrent,
  premiumPublicPlans,
  premiumSubscriptionBlocksNewCheckout,
  resolvePremiumStripeKey,
} from "../../../../lib/boardAccess";
import { premiumChargeCents, premiumSalesPreviewEnabled, premiumStripeRecurring } from "../../../../lib/premiumCatalog";
import { premiumOfferCookieFromHeader, premiumOfferState } from "../../../../lib/premiumOffer";
import { chargeForStoredJob, resolveEmployerStripeKey } from "../../../../lib/employerPlans";
import { stripeScopeMetadata } from "../../../../lib/stripeWebhookInbox";
import { checkoutAllowedForCompany } from "../../../../lib/companyAccess";
import { loadMembership, membershipTableReady } from "../../../../lib/companyAccessDb";
import { premiumCheckoutBranding } from "../../../../lib/premiumCheckoutBranding";
import { boardPremiumReturnUrls } from "../../../../lib/welcomeCheckout";

type StripeJobRow = {
  id: string;
  title: string;
  status?: string | null;
  plan_price: number | null;
  plan_type: string | null;
  stripe_payment_status?: string | null;
  origin?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  published_at?: string | null;
  unpublished_at?: string | null;
  description?: string | null;
  salary?: string | null;
  apply_url?: string | null;
  location?: string | null;
  remote_policy?: string | null;
  timestamp?: number | null;
  companies?: { name?: string | null } | Array<{ name?: string | null }> | null;
};

export const runtime = "nodejs";

export async function GET() {
  const premiumKey = resolvePremiumStripeKey();
  return NextResponse.json({
    available: premiumCheckoutOpen(undefined, premiumKey),
    plans: premiumPublicPlans(),
  });
}

/** Premium returns to the site that started checkout. Production stays on the public URL. */
function boardReturnOrigin(request: Request) {
  const raw = request.headers.get("origin") || "";
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "careerspal-staging.vercel.app") {
      return `${url.protocol}//${url.host}`;
    }
  } catch {
    /* fall through to the public site */
  }
  return getPublicSiteUrl();
}

export async function POST(request: Request) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    return NextResponse.json({ error: "Missing Stripe secret key." }, { status: 500 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.profile.role !== "admin") {
    const limiter = checkRateLimit(`checkout:${auth.profile.id}`, { windowMs: 60_000, max: 20 });
    if (!limiter.allowed) {
      return NextResponse.json({ error: "Too many checkout attempts." }, { status: 429 });
    }
  }

  const body = (await request.json()) as {
    jobId?: string;
    price?: number;
    planName?: string;
    adminInternalPlan?: boolean;
    purpose?: string;
    interval?: string;
    screenToken?: string;
    returnJobId?: string;
    cancelTo?: string;
  };
  if (body.purpose === "board_access") {
    const interval = premiumIntervalFromBody(body.interval);
    if (!interval) {
      return NextResponse.json({ error: "Choose a Premium plan." }, { status: 400 });
    }
    const premiumKey = resolvePremiumStripeKey();
    if (!premiumCheckoutOpen(undefined, premiumKey) || !premiumLiveBuyerAllowed(auth.user.email, premiumKey)) {
      return NextResponse.json({ error: "Premium checkout is not open." }, { status: 403 });
    }
    const origin = boardReturnOrigin(request);
    const preview = premiumSalesPreviewEnabled();
    const offer = premiumOfferState(premiumOfferCookieFromHeader(request.headers.get("cookie")));
    const priced = preview ? premiumChargeCents(interval, offer.active) : null;
    const charge = priced
      ? { currency: priced.currency, unitAmount: priced.renewUnitAmount, interval }
      : premiumCheckoutAmount(interval);
    if (preview && !priced) {
      return NextResponse.json({ error: "Choose a Premium plan." }, { status: 400 });
    }
    const introActive = Boolean(preview && priced?.intro && offer.active);
    try {
      const stripe = new Stripe(premiumKey, { apiVersion: "2026-01-28.clover" });
      const priceId = premiumPriceIdForInterval(premiumKey, interval);
      let catalogPriceId = "";
      if (priceId) {
        try {
          const price = await stripe.prices.retrieve(priceId);
          if (premiumPriceIsCurrent(price, interval)) catalogPriceId = priceId;
        } catch {
          catalogPriceId = "";
        }
      }
      if (!catalogPriceId && !premiumLiveCheckoutAllowsInlinePrice(premiumKey)) {
        return NextResponse.json({ error: "Premium checkout is not configured." }, { status: 503 });
      }
      let introCoupon = introActive ? premiumIntroCouponForInterval(interval) : "";
      if (introActive && !introCoupon && premiumKey.startsWith("sk_test_") && priced) {
        const amountOff = priced.renewUnitAmount - priced.unitAmount;
        if (amountOff > 0) {
          const coupon = await stripe.coupons.create({
            amount_off: amountOff,
            currency: "usd",
            duration: "once",
            name: `CareersPal Premium ${interval} welcome`,
            max_redemptions: 1,
          });
          introCoupon = coupon.id;
        }
      }
      if (introActive && !introCoupon) {
        return NextResponse.json({ error: "The welcome offer could not be applied." }, { status: 409 });
      }
      const { data: billing } = await supabaseAdmin
        .from("profiles")
        .select("stripe_customer_id,stripe_subscription_status")
        .eq("id", auth.profile.id)
        .maybeSingle();
      const billingRow = billing as { stripe_customer_id?: string | null; stripe_subscription_status?: string | null } | null;
      const existingCustomer = billingRow?.stripe_customer_id || undefined;
      if (premiumSubscriptionBlocksNewCheckout([billingRow?.stripe_subscription_status])) {
        return NextResponse.json({ error: "Premium is already active on this account." }, { status: 409 });
      }
      if (existingCustomer) {
        const existing = await stripe.subscriptions.list({ customer: existingCustomer, status: "all", limit: 20 });
        if (premiumSubscriptionBlocksNewCheckout(existing.data.map((subscription) => subscription.status))) {
          return NextResponse.json({ error: "Premium is already active on this account." }, { status: 409 });
        }
      }
      const returnJobId = /^[A-Za-z0-9_-]{1,80}$/.test(body.returnJobId || "") ? String(body.returnJobId) : "";
      const returns = boardPremiumReturnUrls(origin, { returnJobId, cancelTo: body.cancelTo });
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        payment_method_types: ["card"],
        branding_settings: premiumCheckoutBranding(),
        line_items: [
          catalogPriceId
            ? { price: catalogPriceId, quantity: 1 }
            : {
                price_data: {
                  currency: charge.currency,
                  product_data: {
                    name:
                    interval === "year"
                      ? "CareersPal Premium yearly"
                      : interval === "quarter"
                        ? "CareersPal Premium quarterly"
                        : "CareersPal Premium",
                    description: "Instant alerts while Premium is active. A free account keeps the Tuesday email.",
                  },
                  unit_amount: charge.unitAmount,
                  recurring: premiumStripeRecurring(interval),
                },
                quantity: 1,
              },
        ],
        success_url: returns.successUrl,
        cancel_url: returns.cancelUrl,
        ...(introCoupon ? { discounts: [{ coupon: introCoupon }] } : {}),
        client_reference_id: auth.profile.id,
        customer: existingCustomer,
        customer_email: existingCustomer ? undefined : auth.profile.email || undefined,
        metadata: stripeScopeMetadata({
          purpose: "board_access",
          profileId: auth.profile.id,
          premiumInterval: interval,
          premiumOffer: introActive ? "welcome" : "regular",
          premiumCharge: String(introActive && priced ? priced.unitAmount : charge.unitAmount),
          ...(returnJobId ? { returnJobId } : {}),
        }),
        subscription_data: {
          metadata: stripeScopeMetadata({
            purpose: "board_access",
            profileId: auth.profile.id,
            premiumInterval: interval,
          }),
        },
      });
      return NextResponse.json({ url: session.url });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Stripe checkout failed.";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }
  if (!body?.jobId) {
    return NextResponse.json({ error: "Missing jobId." }, { status: 400 });
  }

  let jobQuery = await supabaseAdmin
    .from("jobs")
    .select("id,title,description,salary,apply_url,location,remote_policy,status,plan_price,plan_type,stripe_payment_status,origin,created_by,company_id,created_at,published_at,unpublished_at,timestamp,companies(name)")
    .eq("id", body.jobId)
    .single();
  if (jobQuery.error) {
    jobQuery = await supabaseAdmin
      .from("jobs")
      .select("id,title,description,salary,apply_url,location,remote_policy,status,plan_price,plan_type,stripe_payment_status,created_by,created_at,published_at,timestamp,companies(name)")
      .eq("id", body.jobId)
      .single();
  }
  const job = jobQuery.data;
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const jobRow = job as StripeJobRow;
  const isOwner = jobRow.created_by && jobRow.created_by === auth.profile.id;
  if (!isOwner && auth.profile.role !== "admin") {
    return NextResponse.json(
      { error: "This listing is linked to a different account. Please resubmit the role from your account." },
      { status: 403 },
    );
  }
  const companyName = Array.isArray(jobRow.companies) ? jobRow.companies[0]?.name : jobRow.companies?.name;
  const listingFields = {
    title: jobRow.title,
    description: jobRow.description,
    salary: jobRow.salary,
    apply_url: jobRow.apply_url,
    company: companyName,
    location: jobRow.location,
    remote_policy: jobRow.remote_policy,
  };
  const skipAi = verifyScreenPass(body.screenToken, listingFields);
  const screen = await screenListingForBoard(listingFields, {
    skipAi,
    admitAi: (calls) => admitListingAi(auth.profile.id, calls),
  });
  if (screen.decision !== "publish") {
    return NextResponse.json(
      {
        error: screen.reasons[0] || "This listing does not meet the board bar yet.",
        issues: screen.issues,
        reasons: screen.reasons,
      },
      { status: 400 },
    );
  }
  const isRenew = body.purpose === "republish" || body.purpose === "renew";
  const checkoutStatus = String(jobRow.status || "draft");
  if (!isRenew && checkoutStatus !== "draft" && checkoutStatus !== "pending_review") {
    return NextResponse.json(
      { error: "This listing is not waiting for payment." },
      { status: 409 },
    );
  }
  const { paidListingAlreadySettled, publishPaidEmployerListingAfterPayment } = await import(
    "../../../../lib/jobs/paidEmployerPublish"
  );
  if (!isRenew && paidListingAlreadySettled(jobRow)) {
    const published = await publishPaidEmployerListingAfterPayment(supabaseAdmin, jobRow.id, {
      admitAi: (calls) => admitListingAi(auth.profile.id, calls),
    });
    if (published.status !== "published") {
      return NextResponse.json(
        {
          error: published.reasons[0] || "This listing does not meet the board bar yet.",
          issues: published.issues,
          reasons: published.reasons,
        },
        { status: 400 },
      );
    }
    const origin =
      (request.headers.get("origin") || "").replace(/\/+$/, "") || getPublicSiteUrl();
    await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);
    return NextResponse.json({ url: `${origin}/dashboard/employer`, published: true });
  }
  if (isRenew && !canRenewUnpublished(jobRow)) {
    return NextResponse.json(
      { error: "This listing can no longer be renewed. Unpublished listings are removed after 90 days." },
      { status: 400 },
    );
  }
  const charge = chargeForStoredJob({
    planType: jobRow.plan_type,
    planPrice: jobRow.plan_price,
    renew: isRenew,
  });
  if ("error" in charge) {
    return NextResponse.json({ error: charge.error }, { status: 400 });
  }
  if (charge.adminTest && !canUseAdminTestPlan({ role: auth.profile.role, email: auth.profile.email })) {
    return NextResponse.json({ error: "The $1 test plan is for admins." }, { status: 403 });
  }
  const companyId = (jobRow as StripeJobRow & { company_id?: string | null }).company_id || "";
  if (companyId) {
    const ready = await membershipTableReady(supabaseAdmin);
    if (ready) {
      const company = await supabaseAdmin.from("companies").select("created_by").eq("id", companyId).maybeSingle();
      const membership = await loadMembership(supabaseAdmin, companyId, auth.profile.id);
      const allowed = checkoutAllowedForCompany({
        membershipReady: true,
        membership,
        createdByProfile: company.data?.created_by === auth.profile.id,
      });
      if (!allowed) {
        return NextResponse.json(
          { error: "This company is already listed. Request access to post jobs under its existing profile. Payment stays closed until an admin approves it." },
          { status: 409 },
        );
      }
    }
  }
  const employerKey = resolveEmployerStripeKey();
  if (!employerKey) {
    return NextResponse.json(
      { error: "Employer checkout is not switched on. Listings use their own Stripe key, separate from candidate Premium." },
      { status: 403 },
    );
  }
  const planName = isRenew ? RENEW_PLAN_NAME : charge.planType;
  const origin =
    (request.headers.get("origin") || "").replace(/\/+$/, "") || getPublicSiteUrl();

  try {
    const stripe = new Stripe(employerKey, { apiVersion: "2026-01-28.clover" });
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: isRenew
                ? `${planName} listing renewal`
                : charge.adminTest
                  ? "CareersPal admin Stripe test"
                  : `${planName} Job Listing`,
              description: `${jobRow.title} at ${companyName || "Company"}`,
            },
            unit_amount: charge.unitAmountCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout?jobId=${jobRow.id}`,
      metadata: stripeScopeMetadata({
        jobId: jobRow.id,
        purpose: isRenew ? "republish" : "new",
        planType: planName,
        amountCents: String(charge.unitAmountCents),
        currency: "usd",
      }),
      payment_intent_data: {
        metadata: stripeScopeMetadata({
          jobId: jobRow.id,
          purpose: "employer_listing",
          planType: planName,
          amountCents: String(charge.unitAmountCents),
        }),
      },
    });

    await supabaseAdmin
      .from("jobs")
      .update({
        stripe_session_id: session.id,
        stripe_payment_status: "pending",
      })
      .eq("id", jobRow.id);

    return NextResponse.json({ url: session.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe checkout failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
