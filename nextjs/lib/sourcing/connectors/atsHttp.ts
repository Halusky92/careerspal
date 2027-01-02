export const RETRY_AFTER_DEFAULT_MS = 15 * 60 * 1000;
export const RETRY_AFTER_MAX_MS = 6 * 60 * 60 * 1000;

export class AtsHttpError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;

  constructor(message: string, status: number, retryAfterMs: number | null) {
    super(message);
    this.name = "AtsHttpError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Retry-After is seconds or an HTTP date. Missing or invalid values return null. */
export function parseRetryAfterMs(header: string | null | undefined, nowMs = Date.now()): number | null {
  const raw = (header || "").trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Math.min(RETRY_AFTER_MAX_MS, Number(raw) * 1000);
  const at = Date.parse(raw);
  if (!Number.isFinite(at)) return null;
  return Math.min(RETRY_AFTER_MAX_MS, Math.max(0, at - nowMs));
}

export function throwIfAtsHttpFailed(res: Response, label: string, nowMs = Date.now()): void {
  if (res.ok) return;
  const parsed = parseRetryAfterMs(res.headers.get("retry-after"), nowMs);
  const retryAfterMs = res.status === 429 ? (parsed ?? RETRY_AFTER_DEFAULT_MS) : parsed;
  const suffix = res.status === 429 && retryAfterMs != null ? ` retry-after=${Math.ceil(retryAfterMs / 1000)}` : "";
  throw new AtsHttpError(`${label} (${res.status})${suffix}`, res.status, res.status === 429 ? retryAfterMs : null);
}

export function retryAfterMsFromError(error: unknown): number | null {
  if (error instanceof AtsHttpError && error.retryAfterMs != null) return error.retryAfterMs;
  const message = error instanceof Error ? error.message : "";
  const match = message.match(/retry-after=(\d+)/i);
  if (match) return Math.min(RETRY_AFTER_MAX_MS, Number(match[1]) * 1000);
  if (/\(429\)/.test(message)) return RETRY_AFTER_DEFAULT_MS;
  return null;
}

export function isHttp429(error: unknown): boolean {
  if (error instanceof AtsHttpError) return error.status === 429;
  const message = error instanceof Error ? error.message : "";
  return /\(429\)/.test(message);
}

/** Timeout or abort after some board progress can resume. HTTP errors, including 429, are failures. */
export function shouldResumeAfterError(message: string, madeProgress: boolean): boolean {
  if (!madeProgress) return false;
  if (/\(429\)/.test(message)) return false;
  return /aborted|timeout/i.test(message);
}

export function failureHttpSummary(error: unknown, nowMs = Date.now()): Record<string, unknown> | null {
  const retryAfterMs = retryAfterMsFromError(error);
  const status = error instanceof AtsHttpError ? error.status : /\((\d{3})\)/.exec(error instanceof Error ? error.message : "")?.[1];
  if (retryAfterMs == null && status == null) return null;
  const summary: Record<string, unknown> = {};
  if (status != null) summary.httpStatus = typeof status === "string" ? Number(status) : status;
  if (retryAfterMs != null) {
    summary.retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    summary.retryAfterUntil = new Date(nowMs + retryAfterMs).toISOString();
  }
  return summary;
}
