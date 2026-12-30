/** Read-only Premium celebration checks. Opening the URL does not grant Premium. */

const JOB_ID = /^[A-Za-z0-9_-]{1,80}$/;

export const WELCOME_CONFIRM_TRIES = 8;
export const WELCOME_CONFIRM_WAIT_MS = 2000;

export type WelcomeCheckoutState =
  | { state: "ready"; returnJobId: string }
  | { state: "pending" }
  | { state: "unpaid" }
  | { state: "foreign" }
  | { state: "missing" };

export function premiumEntitledNow(
  input: { premiumUntil?: string | null; subscriptionStatus?: string | null },
  now = Date.now(),
) {
  const until = input.premiumUntil ? Date.parse(input.premiumUntil) : 0;
  if (Number.isFinite(until) && until > now) return true;
  const status = input.subscriptionStatus || "";
  return status === "active" || status === "trialing";
}

export function welcomeCheckoutState(input: {
  sessionProfileId: string;
  viewerId: string;
  purpose: string;
  paid: boolean;
  processing?: boolean;
  entitled: boolean;
  returnJobId: string;
}): WelcomeCheckoutState {
  if (input.purpose !== "board_access") return { state: "missing" };
  if (!input.sessionProfileId || input.sessionProfileId !== input.viewerId) return { state: "foreign" };
  if (!input.paid) return { state: input.processing ? "pending" : "unpaid" };
  if (!input.entitled) return { state: "pending" };
  const returnJobId = JOB_ID.test(input.returnJobId) ? input.returnJobId : "";
  return { state: "ready", returnJobId };
}

/** Stripe replaces this token. It must stay unencoded. */
export const CHECKOUT_SESSION_TOKEN = "{CHECKOUT_SESSION_ID}";

export function safePremiumCancelPath(value?: string) {
  const fallback = "/upgrade";
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  let url: URL;
  try {
    url = new URL(value, "https://www.careerspal.com");
  } catch {
    return fallback;
  }
  if (url.pathname !== "/upgrade" && url.pathname !== "/onboard/premium") return fallback;
  const job = url.searchParams.get("jobId") || "";
  if (job && !JOB_ID.test(job)) return fallback;
  const feature = url.searchParams.get("feature") || "";
  const allowedFeature = feature === "apply" || feature === "alerts" || feature === "matching" || feature === "search";
  const params = new URLSearchParams();
  if (job) params.set("jobId", job);
  if (allowedFeature) params.set("feature", feature);
  const query = params.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}

export function boardPremiumReturnUrls(origin: string, input: { returnJobId?: string; cancelTo?: string }) {
  const base = origin.replace(/\/+$/, "");
  const job = JOB_ID.test(input.returnJobId || "") ? input.returnJobId : "";
  const successUrl = `${base}/onboard/welcome?session_id=${CHECKOUT_SESSION_TOKEN}${job ? `&job=${encodeURIComponent(job)}` : ""}`;
  const cancelUrl = `${base}${safePremiumCancelPath(input.cancelTo)}`;
  return { successUrl, cancelUrl };
}

export const WELCOME_SESSION_KEY = "cp_welcome_session";

export function rememberWelcomeSession(sessionId: string) {
  if (!sessionId.startsWith("cs_")) return;
  try {
    sessionStorage.setItem(WELCOME_SESSION_KEY, sessionId);
  } catch {
    // The celebration can still confirm from the URL.
  }
}

export function rememberedWelcomeSession() {
  try {
    const value = sessionStorage.getItem(WELCOME_SESSION_KEY) || "";
    return value.startsWith("cs_") ? value : "";
  } catch {
    return "";
  }
}

export function welcomeSessionId(search: string, stored = rememberedWelcomeSession()) {
  const fromUrl = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("session_id") || "";
  if (fromUrl.startsWith("cs_")) return fromUrl;
  return stored.startsWith("cs_") ? stored : "";
}

const SECRET_QUERY = ["access_token", "refresh_token", "code", "token_hash", "provider_token"];

/** Path and safe query only. Drops the hash and auth secrets. */
export function welcomeUrlWithoutSecrets(href: string) {
  const url = new URL(href, "https://www.careerspal.com");
  url.hash = "";
  for (const key of SECRET_QUERY) url.searchParams.delete(key);
  const qs = url.searchParams.toString();
  return `${url.pathname}${qs ? `?${qs}` : ""}`;
}
