import { PLAN_PRICES } from "./plans";

/**
 * Price for a Standard listing.
 * A logged-out Start pack stays at $0 until sign-in.
 * After sign-in, the first listing is free once per company and account.
 * A company that already used it pays Standard.
 */
export function employerStandardPrice(input: {
  signedIn: boolean;
  eligibilityKnown: boolean;
  eligible: boolean;
  price: number;
}): number {
  if (input.price === PLAN_PRICES.test) return PLAN_PRICES.test;
  if (!input.eligibilityKnown) return input.price;
  if (input.eligible) return PLAN_PRICES.startPack;
  if (input.signedIn && input.price === PLAN_PRICES.startPack) return PLAN_PRICES.standard;
  return input.price;
}

/** Start pack copy: eligible accounts, and a logged-out employer who chose the free listing. */
export function showsStartPackOffer(input: { planType: string; price: number; eligible: boolean }): boolean {
  if (input.planType !== "Standard" || input.price === PLAN_PRICES.test) return false;
  return input.eligible || input.price === PLAN_PRICES.startPack;
}
