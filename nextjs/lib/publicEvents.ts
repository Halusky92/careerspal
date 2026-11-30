import { track } from "@vercel/analytics";

export const PUBLIC_EVENTS = [
  "apply_click",
  "premium_click",
  "checkout_started",
  "signup_completed",
  "subscription_completed",
  "alert_subscribed",
] as const;

export type PublicEvent = (typeof PUBLIC_EVENTS)[number];

const ALLOWED = new Set<string>(PUBLIC_EVENTS);

/** One event name per browser session. Nothing but the name is sent. */
export function trackPublicEvent(name: PublicEvent, dedupeKey = "once") {
  if (typeof window === "undefined" || !ALLOWED.has(name)) return;
  const key = `cp_va_${name}_${dedupeKey}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch {
    return;
  }
  track(name);
}
