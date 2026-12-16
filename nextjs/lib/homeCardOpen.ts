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

/** Guests sign in or register first. The return address keeps the category chip. */
export function homeRoleTapHref(input: {
  jobId: string;
  category?: string | null;
  signedIn: boolean;
}): string {
  const board = homeRoleBoardHref(input.jobId, input.category);
  if (!input.signedIn) return `/auth?from=${encodeURIComponent(board)}`;
  return board;
}
