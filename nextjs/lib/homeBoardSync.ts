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
