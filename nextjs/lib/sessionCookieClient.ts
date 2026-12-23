import { AUTH_SESSION_TIMEOUT_MS } from "./authBoot";

let lastSessionSyncId = 0;
let generation = 0;
let synced: string | null = null;
let ready = false;
let job: { token: string | null; promise: Promise<boolean>; generation: number } | null = null;

function nextSessionSyncId() {
  lastSessionSyncId = Math.max(lastSessionSyncId + 1, Date.now());
  return lastSessionSyncId;
}

export function peekSyncedSessionToken() {
  return synced;
}

export function isSessionMirrorReady() {
  return ready;
}

export function markSessionMirrorReady() {
  ready = true;
}

/** Test isolation only. */
export function resetSessionCookieClientForTests() {
  lastSessionSyncId = 0;
  generation = 0;
  synced = null;
  ready = false;
  job = null;
}

async function sendSessionCookie(token: string | null, syncId: number) {
  const response = await fetch("/api/auth/session", {
    method: token ? "POST" : "DELETE",
    headers: {
      "x-cp-session-sync": String(syncId),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(AUTH_SESSION_TIMEOUT_MS),
  });
  return response.ok;
}

/**
 * Mirrors the current access token into the HttpOnly cookie.
 * A repeated call for the same token shares one request.
 * A newer call, usually logout, supersedes an older refresh.
 * Failure does not throw and does not clear the Supabase session.
 */
export function syncAccessCookie(token: string | null): Promise<boolean> {
  if (job && job.token === token) return job.promise;
  if (!job && token === synced) return Promise.resolve(true);

  const generationAtStart = ++generation;
  const syncId = nextSessionSyncId();
  const promise = (async () => {
    let ok = false;
    for (let attempt = 0; attempt < 2 && generation === generationAtStart; attempt += 1) {
      try {
        ok = await sendSessionCookie(token, syncId);
      } catch {
        ok = false;
      }
      if (ok) break;
    }
    if (ok && generation === generationAtStart) synced = token;
    return ok && generation === generationAtStart;
  })();

  job = { token, promise, generation: generationAtStart };
  void promise.finally(() => {
    if (job?.generation === generationAtStart) job = null;
  });
  return promise;
}
