import { tierForPublicList, type BoardTier } from "./boardAccess";

export type HomeProfile = {
  role?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
};

export type HomeSync = {
  tier: BoardTier | null;
  request: number;
};

export function homeViewerTier(accessToken: string | null | undefined, profile: HomeProfile | null): BoardTier {
  return tierForPublicList({
    signedIn: Boolean(accessToken),
    role: profile?.role,
    premiumUntil: profile?.premiumUntil,
    subscriptionStatus: profile?.subscriptionStatus,
  });
}

/** A Supabase session in this browser. The homepage must not wait on the auth request to hide Compass. */
export function readStoredAccount(): boolean {
  if (typeof window === "undefined") return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i) || "";
      if (!key.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      const raw = window.localStorage.getItem(key) || "";
      if (raw.includes("access_token")) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/** Compass under the cards is for a settled guest. Any account, including Premium, keeps Browse all jobs. */
export function showGuestNextRole(authLoading: boolean, hasAccount: boolean) {
  return !authLoading && !hasAccount;
}

/** The homepage shows every live role. The Tuesday email still waits out the 72-hour mark. */
export function jobsForHomeViewer<T>(jobs: T[], _tier: BoardTier, _now = Date.now()): T[] {
  return jobs;
}

/** The first settled session reuses the server list. A later tier change fetches once. */
export function nextHomeSync(sync: HomeSync, tier: BoardTier, initialAccess: BoardTier): { sync: HomeSync; fetch: boolean } {
  if (sync.tier === tier) return { sync, fetch: false };
  if (sync.tier === null && tier === initialAccess) {
    return { sync: { tier, request: sync.request }, fetch: false };
  }
  return { sync: { tier, request: sync.request + 1 }, fetch: true };
}

/** A response applies only to the latest request for the tier that is on screen now. */
export function acceptHomeResponse(sync: HomeSync, request: number, requestedTier: BoardTier): boolean {
  return sync.request === request && sync.tier === requestedTier;
}

/** Server HTML already matches visitor tier and filters — skip the mount refetch. */
export function shouldReuseBoardSsr(input: {
  tier: BoardTier;
  initialAccess: BoardTier;
  filterKey: string;
  initialFilterKey: string;
  initialJobCount: number;
  savedFilter: boolean;
}): boolean {
  return (
    input.tier === input.initialAccess &&
    input.filterKey === input.initialFilterKey &&
    input.initialJobCount > 0 &&
    !input.savedFilter
  );
}
