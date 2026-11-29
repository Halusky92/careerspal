export const ACCESS_COOKIE = "cp_access_token";
export const SESSION_SYNC_COOKIE = "cp_session_sync";

const PRODUCTION_ORIGINS = new Set(["https://www.careerspal.com", "https://careerspal.com"]);

/**
 * HttpOnly copy of the Supabase access token for middleware and the viewer tier.
 * The refresh token stays in Supabase browser storage. That copy is still readable
 * by script on the page, so this does not finish the XSS problem.
 */
export function sessionCookieSecure(nodeEnv: string) {
  return nodeEnv === "production";
}

export function sessionOriginAllowed(origin: string | null, host: string | null, nodeEnv: string) {
  if (!origin || !host) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const requestHost = host.split(",")[0]?.trim().toLowerCase();
  if (!requestHost || url.host.toLowerCase() !== requestHost) return false;
  if (PRODUCTION_ORIGINS.has(url.origin)) return true;
  if (nodeEnv === "production") return false;
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

export function jwtExp(token: string): number | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(globalThis.atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

/** Seconds until the verified access token expires. Past or missing exp is refused. */
export function sessionMaxAgeSeconds(token: string, nowMs: number) {
  const exp = jwtExp(token);
  if (exp == null) return null;
  const maxAge = exp - Math.floor(nowMs / 1000);
  if (maxAge <= 0) return null;
  return maxAge;
}

export function sessionSyncIsCurrent(previous: number, next: number) {
  return Number.isInteger(next) && next > 0 && next >= previous;
}

export function readSessionSyncId(value: string | null | undefined) {
  if (!value) return 0;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Anonymous browsing does not call the session route. A call happens only when
 * a real token appears, changes, or is cleared after a session existed.
 */
export function shouldSyncSession(input: {
  loading: boolean;
  token: string | null;
  synced: string | null;
  initialized: boolean;
}) {
  if (input.loading) return "skip" as const;
  if (!input.initialized) return input.token ? ("post" as const) : ("skip" as const);
  if (input.token === input.synced) return "skip" as const;
  return input.token ? ("post" as const) : ("delete" as const);
}
