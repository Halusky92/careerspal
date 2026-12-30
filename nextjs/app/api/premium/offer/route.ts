import { NextResponse } from "next/server";
import {
  activePremiumCatalog,
  premiumCatalogPublicPlans,
  premiumChargeCents,
  premiumSalesPreviewEnabled,
} from "../../../../lib/premiumCatalog";
import {
  PREMIUM_OFFER_COOKIE,
  PREMIUM_OFFER_COOKIE_MAX_AGE,
  premiumOfferCookieFromHeader,
  premiumOfferState,
  startPremiumOffer,
} from "../../../../lib/premiumOffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cookieSecure() {
  return process.env.NODE_ENV === "production";
}

export async function GET(request: Request) {
  const preview = premiumSalesPreviewEnabled();
  const catalog = activePremiumCatalog();
  const existing = premiumOfferCookieFromHeader(request.headers.get("cookie"));
  const current = premiumOfferState(existing);
  const started = preview && !current.startedAt ? startPremiumOffer() : null;
  const state = started
    ? premiumOfferState(started.cookie)
    : current;
  const offerActive = preview && state.active;
  const plans = (["year", "quarter", "month"] as const)
    .map((interval) => {
      const charge = premiumChargeCents(interval, offerActive, catalog);
      if (!charge) return null;
      return {
        interval,
        unitAmount: charge.unitAmount,
        renewUnitAmount: charge.renewUnitAmount,
        intro: charge.intro,
        months: charge.months,
      };
    })
    .filter(Boolean);

  const response = NextResponse.json({
    preview,
    offerActive,
    expiresAt: state.expiresAt,
    remainingMs: state.remainingMs,
    catalog: catalog.id,
    monthlyBaseline: catalog.monthlyBaseline,
    plans,
    publicPlans: premiumCatalogPublicPlans(catalog),
  });
  response.headers.set("Cache-Control", "no-store");
  if (started?.cookie) {
    response.cookies.set({
      name: PREMIUM_OFFER_COOKIE,
      value: started.cookie,
      httpOnly: true,
      secure: cookieSecure(),
      sameSite: "lax",
      path: "/",
      maxAge: PREMIUM_OFFER_COOKIE_MAX_AGE,
    });
  }
  return response;
}
