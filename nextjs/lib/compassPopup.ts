export const COMPASS_POPUP_SEEN_KEY = "cp_compass_popup_seen";
export const COMPASS_POPUP_FROM_KEY = "cp_compass_popup_from";
export const COMPASS_POPUP_TTL_MS = 24 * 60 * 60 * 1000;
export const COMPASS_POPUP_ACTIVE_MS = 25_000;
export const COMPASS_POPUP_SCROLL_RATIO = 0.6;
export const COMPASS_POPUP_COMPASS_HREF = "/onboard";

export type CompassPopupPage = "job" | "company";

export const COMPASS_POPUP_COPY: Record<CompassPopupPage, { title: string; body: string }> = {
  job: {
    title: "Is this the right role for you?",
    body: "Discover more opportunities matched to your experience and salary expectations.",
  },
  company: {
    title: "Looking for more companies like this?",
    body: "Discover opportunities matched to your career goals.",
  },
};

export const COMPASS_POPUP_BUTTON = "Find my matches";
export const COMPASS_POPUP_TRUST = "Built for Operations professionals worldwide.";
export const COMPASS_POPUP_FACES = [
  "/upgrade-faces/woman-glasses.jpg",
  "/upgrade-faces/woman.jpg",
  "/upgrade-faces/man.jpg",
  "/upgrade-faces/woman-blonde-glasses.jpg",
] as const;

export function compassPopupPage(pathname: string): CompassPopupPage | null {
  const path = (pathname || "").split(/[?#]/, 1)[0] || "";
  if (path === "/jobs/notion") return null;
  if (/^\/jobs\/[^/]+$/.test(path)) return "job";
  if (/^\/companies\/[^/]+$/.test(path)) return "company";
  return null;
}

export function compassPopupSeenRecently(seenAt: number | null, now = Date.now()): boolean {
  if (!seenAt || !Number.isFinite(seenAt) || seenAt <= 0) return false;
  return now - seenAt < COMPASS_POPUP_TTL_MS;
}

export function readCompassPopupSeenAt(store?: Pick<Storage, "getItem"> | null): number | null {
  try {
    const raw = (store ?? (typeof window === "undefined" ? null : window.localStorage))?.getItem(COMPASS_POPUP_SEEN_KEY);
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function markCompassPopupSeen(now = Date.now(), store?: Pick<Storage, "setItem"> | null) {
  try {
    (store ?? (typeof window === "undefined" ? null : window.localStorage))?.setItem(COMPASS_POPUP_SEEN_KEY, String(now));
  } catch {
    // A blocked store still hides the popup for this page view.
  }
}

export function markCompassPopupStarted(store?: Pick<Storage, "setItem"> | null) {
  try {
    (store ?? (typeof window === "undefined" ? null : window.localStorage))?.setItem(
      COMPASS_POPUP_FROM_KEY,
      String(Date.now()),
    );
  } catch {
    // Completion can still be measured in this tab if storage is blocked.
  }
}

export function compassPopupStartedRecently(store?: Pick<Storage, "getItem"> | null, now = Date.now()): boolean {
  try {
    const raw = (store ?? (typeof window === "undefined" ? null : window.localStorage))?.getItem(COMPASS_POPUP_FROM_KEY);
    const value = Number(raw);
    return compassPopupSeenRecently(Number.isFinite(value) ? value : null, now);
  } catch {
    return false;
  }
}

export function compassPopupScrollReached(input: {
  scrollY: number;
  innerHeight: number;
  scrollHeight: number;
}): boolean {
  const maxScroll = input.scrollHeight - input.innerHeight;
  if (!(maxScroll > 0)) return false;
  return input.scrollY / maxScroll >= COMPASS_POPUP_SCROLL_RATIO;
}

export function compassPopupMayShow(input: {
  page: CompassPopupPage | null;
  authLoading: boolean;
  signedIn: boolean;
  signupPromptOpen: boolean;
  seenRecently: boolean;
  activeMs: number;
  scrolledEnough: boolean;
}): boolean {
  if (!input.page) return false;
  if (input.authLoading || input.signedIn) return false;
  if (input.signupPromptOpen || input.seenRecently) return false;
  return input.activeMs >= COMPASS_POPUP_ACTIVE_MS || input.scrolledEnough;
}

export function compassPopupCompletionPath(pathname: string): boolean {
  const path = (pathname || "").split(/[?#]/, 1)[0] || "";
  return path === "/onboard/account" || path === "/onboard/name" || path === "/onboard/matches";
}
