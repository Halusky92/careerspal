/**
 * Decides whether a job lookup found a public listing, a real miss, or a
 * failure that happened before we could know. Timeouts, 5xx, schema-cache
 * errors, and other failed reads are not a closed or missing role.
 */

export type LookupError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

export class JobLookupUnavailableError extends Error {
  constructor() {
    super("Job lookup unavailable");
    this.name = "JobLookupUnavailableError";
  }
}

export const JOB_LOOKUP_UNAVAILABLE_STATUS = 503;
export const JOB_LOOKUP_UNAVAILABLE_ERROR = "Job lookup unavailable";
export const APPLY_LOOKUP_UNAVAILABLE_NOTICE = "Apply is not available right now.";
export const JOB_NOT_FOUND_ERROR = "Job not found";
export const APPLY_CLOSED_NOTICE = "This role is closed.";

const MISSING_ROW_CODES = new Set(["PGRST116", "22P02"]);

export type JobRowLookup = "found" | "missing" | "unavailable";

export function lookupErrorFromUnknown(error: unknown): LookupError {
  if (error && typeof error === "object") {
    const value = error as LookupError;
    return {
      code: value.code || "FETCH_FAILED",
      message: value.message || String(error),
      details: value.details || null,
      hint: value.hint || null,
    };
  }
  return { code: "FETCH_FAILED", message: String(error || "FETCH_FAILED") };
}

export function isMissingJobLookupError(error: LookupError | null | undefined): boolean {
  if (!error) return false;
  return MISSING_ROW_CODES.has((error.code || "").trim());
}

export function isFailedJobLookup(error: LookupError | null | undefined): boolean {
  if (!error) return false;
  return !isMissingJobLookupError(error);
}

export function classifyJobRowLookup(input: {
  data: unknown;
  error: LookupError | null | undefined;
}): JobRowLookup {
  if (isFailedJobLookup(input.error)) return "unavailable";
  if (input.data) return "found";
  return "missing";
}

export function publicJobLookupFailure(outcome: Exclude<JobRowLookup, "found">): {
  status: number;
  error: string;
} {
  if (outcome === "unavailable") {
    return { status: JOB_LOOKUP_UNAVAILABLE_STATUS, error: JOB_LOOKUP_UNAVAILABLE_ERROR };
  }
  return { status: 404, error: JOB_NOT_FOUND_ERROR };
}

export function applyJobLookupFailure(input: {
  lookup: JobRowLookup;
  status?: string | null;
}): { status: number; notice: string } | null {
  if (input.lookup === "unavailable") {
    return { status: JOB_LOOKUP_UNAVAILABLE_STATUS, notice: APPLY_LOOKUP_UNAVAILABLE_NOTICE };
  }
  if (input.lookup === "missing") {
    return { status: 404, notice: APPLY_CLOSED_NOTICE };
  }
  if (input.status !== "published") {
    return { status: 410, notice: APPLY_CLOSED_NOTICE };
  }
  return null;
}

export type DirectLookup<T> =
  | { outcome: "found"; job: T }
  | { outcome: "missing" }
  | { outcome: "retry"; reason: "not_configured" | "query_failed" };

export function interpretDirectLookup<T>(input: {
  jobId: string | null;
  configured: boolean;
  row: T | null;
  error: LookupError | null;
  isPublic: boolean;
}): DirectLookup<T> {
  if (!input.jobId) return { outcome: "missing" };
  if (!input.configured) return { outcome: "retry", reason: "not_configured" };
  const lookup = classifyJobRowLookup({ data: input.row, error: input.error });
  if (lookup === "unavailable") return { outcome: "retry", reason: "query_failed" };
  if (lookup === "missing") return { outcome: "missing" };
  return input.isPublic ? { outcome: "found", job: input.row as T } : { outcome: "missing" };
}

export type ApiFallback<T> =
  | { outcome: "found"; job: T }
  | { outcome: "missing" }
  | { outcome: "unavailable" };

export function interpretApiFallback<T>(input: {
  reason: "not_configured" | "query_failed";
  status: number | null;
  job: T | null;
  isPublic: boolean;
}): ApiFallback<T> {
  if (input.status === 200 && input.job && input.isPublic) {
    return { outcome: "found", job: input.job };
  }
  // A failed first lookup is not evidence the role is gone, even if a later
  // read answers 404. Timeouts and 5xx must stay on the unavailable path.
  if (input.reason === "query_failed") return { outcome: "unavailable" };
  if (input.status === 404) return { outcome: "missing" };
  return { outcome: "unavailable" };
}
