/** First-party measurement method. Historical rows without this id stay in the legacy bucket. */
export const ANALYTICS_METHOD = "2026-12-22";

/** Methodology date. Production deploy time is recorded separately after release. */
export const ANALYTICS_METHOD_DATE = "2026-12-22";

export const ANALYTICS_METHOD_LABEL = "Site measurement from 22 Dec 2026";

export function isCurrentAnalyticsMethod(method?: string | null) {
  return String(method || "").trim() === ANALYTICS_METHOD;
}
