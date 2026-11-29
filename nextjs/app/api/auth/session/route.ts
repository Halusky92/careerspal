import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  SESSION_SYNC_COOKIE,
  readSessionSyncId,
  sessionCookieSecure,
  sessionMaxAgeSeconds,
  sessionOriginAllowed,
  sessionSyncIsCurrent,
} from "../../../../lib/authSession";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const SYNC_MAX_AGE = 60 * 60 * 24 * 30;

function empty(status: number) {
  return new NextResponse(null, { status, headers: NO_STORE });
}

function bearer(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

function cookieFlags(secure: boolean) {
  return { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
}

function applySync(response: NextResponse, syncId: number, secure: boolean) {
  response.cookies.set({
    name: SESSION_SYNC_COOKIE,
    value: String(syncId),
    ...cookieFlags(secure),
    maxAge: SYNC_MAX_AGE,
  });
}

function clearAccess(response: NextResponse, secure: boolean) {
  response.cookies.set({
    name: ACCESS_COOKIE,
    value: "",
    ...cookieFlags(secure),
    maxAge: 0,
  });
}

async function sessionResponse(request: NextRequest, method: "POST" | "DELETE") {
  const secure = sessionCookieSecure(process.env.NODE_ENV || "");
  if (!sessionOriginAllowed(request.headers.get("origin"), request.headers.get("host"), process.env.NODE_ENV || "")) {
    return empty(403);
  }

  const syncId = Number(request.headers.get("x-cp-session-sync"));
  if (!Number.isInteger(syncId) || syncId <= 0) return empty(400);
  const previous = readSessionSyncId(request.cookies.get(SESSION_SYNC_COOKIE)?.value);
  if (!sessionSyncIsCurrent(previous, syncId)) return empty(204);

  if (method === "DELETE") {
    const response = empty(204);
    applySync(response, syncId, secure);
    clearAccess(response, secure);
    return response;
  }

  const token = bearer(request);
  if (!token || !supabaseAdmin) return empty(token ? 503 : 401);

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) return empty(401);
  } catch {
    return empty(401);
  }

  const maxAge = sessionMaxAgeSeconds(token, Date.now());
  if (maxAge == null) return empty(401);

  const response = empty(204);
  applySync(response, syncId, secure);
  response.cookies.set({
    name: ACCESS_COOKIE,
    value: token,
    ...cookieFlags(secure),
    maxAge,
  });
  return response;
}

export function POST(request: NextRequest) {
  return sessionResponse(request, "POST");
}

export function DELETE(request: NextRequest) {
  return sessionResponse(request, "DELETE");
}
