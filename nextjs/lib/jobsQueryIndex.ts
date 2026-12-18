/** Query keys that make /jobs a filtered view of the one board, not its own page. */
const JOBS_UNINDEXED_KEYS = [
  "jobId",
  "query",
  "q",
  "location",
  "category",
  "workMode",
  "type",
  "sort",
  "salaryMin",
  "salaryMax",
  "salaryMode",
  "tools",
  "tz",
  "seniority",
  "posted",
  "verified",
  "saved",
] as const;

/**
 * The board document is one cached page. A filter or an open role is the same
 * document with a different address, so that address stays out of the index.
 */
export function jobsDocumentShouldIndex(pathname: string, params: { get(name: string): string | null }): boolean {
  if (pathname !== "/jobs") return true;
  return !JOBS_UNINDEXED_KEYS.some((key) => (params.get(key) || "").trim().length > 0);
}
