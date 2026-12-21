import { CANONICAL_ORIGIN } from "./alerts/siteUrl";

/** Order-summary side of hosted Checkout. Stripe has one background color, and it paints this side. */
export const PREMIUM_CHECKOUT_SUMMARY_COLOR = "#1D1935";

/**
 * Soft card fill from `.cp-job-card` in app/globals.css.
 * Hosted Checkout has no field for the payment panel, so this color is not sent.
 */
export const PREMIUM_CHECKOUT_CARD_COLOR = "#353050";

export const PREMIUM_CHECKOUT_NAME = "CareersPal";

/** Square mark already served at /logo.png. `icon` keeps the name beside it; `logo` replaces the name. */
export function premiumCheckoutLogoUrl() {
  return `${CANONICAL_ORIGIN}/logo.png`;
}

export function premiumCheckoutBranding() {
  return {
    display_name: PREMIUM_CHECKOUT_NAME,
    background_color: PREMIUM_CHECKOUT_SUMMARY_COLOR,
    icon: {
      type: "url" as const,
      url: premiumCheckoutLogoUrl(),
    },
  };
}
