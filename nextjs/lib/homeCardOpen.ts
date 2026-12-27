/** Board address for a homepage card. A selected chip is the /jobs category. */
export function homeRoleBoardHref(jobId: string, category?: string | null): string {
  const id = jobId.trim();
  const params = new URLSearchParams();
  if (id) params.set("jobId", id);
  const cat = (category || "").trim();
  if (cat && cat !== "All Roles") params.set("category", cat);
  const qs = params.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

/** Compass onboarding, where registration already happens. */
export const HOME_CARD_COMPASS_HREF = "/onboard";

/** Guests open the homepage card modal. Signed-in visitors go to the board. */
export function homeCardOpensSignupModal(signedIn: boolean): boolean {
  return !signedIn;
}

/** Signed-in visitors keep the board address. The category chip stays on the URL. */
export function homeRoleTapHref(input: {
  jobId: string;
  category?: string | null;
  signedIn: boolean;
}): string {
  return homeRoleBoardHref(input.jobId, input.category);
}
