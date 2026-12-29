/** Monitoring publish list. Existing pay rules stay unchanged. */
export const ACCEPTED_PUBLISH_CURRENCIES = ["USD", "GBP", "CAD", "EUR", "AUD"] as const;

export function confirmedCurrency(currency?: string | null) {
  return (currency || "").trim().toUpperCase();
}

export function currencyAcceptedForPublishList(currency?: string | null) {
  const code = confirmedCurrency(currency);
  return (ACCEPTED_PUBLISH_CURRENCIES as readonly string[]).includes(code);
}

export function currencyNeedsSeparateReview(currency?: string | null) {
  const code = confirmedCurrency(currency);
  return Boolean(code) && !currencyAcceptedForPublishList(code);
}
