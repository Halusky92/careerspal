import { NextResponse } from "next/server";
import { classifyListingSource } from "../../../../../lib/listingTraffic";
import { uniqueViewerFromRequest } from "../../../../../lib/jobViews";
import { getSupabaseUser } from "../../../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { ANALYTICS_METHOD } from "../../../../../lib/analyticsMethod";
import {
  classifyTrafficAgent,
  clientIpFromRequest,
  countryFromHeaders,
  requestUserAgent,
  visitorKeyFrom,
} from "../../../../../lib/visitClassify";
import {
  classifyJobRowLookup,
  lookupErrorFromUnknown,
  publicJobLookupFailure,
} from "../../../../../lib/jobs/publicJobLookup";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  let job: { id: string; views?: number | null; created_by?: string | null } | null = null;
  let error: { code?: string | null; message?: string | null } | null = null;
  try {
    const result = await supabaseAdmin.from("jobs").select("id,views,created_by").eq("id", id).single();
    job = result.data;
    error = result.error;
  } catch (caught) {
    error = lookupErrorFromUnknown(caught);
  }
  const lookup = classifyJobRowLookup({ data: job, error });
  if (lookup !== "found" || !job) {
    const failure = publicJobLookupFailure(lookup === "found" ? "missing" : lookup);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }

  let body: { source?: string; referrer?: string; path?: string; sessionId?: string } = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text) as typeof body;
  } catch {
    body = {};
  }

  const ip = clientIpFromRequest(request);
  const user = await getSupabaseUser(request);
  const identity = uniqueViewerFromRequest({
    jobId: job.id,
    userId: user?.id,
    sessionId: body.sessionId,
    ip,
  });
  const userAgent = requestUserAgent(request).slice(0, 180);
  const currentViews = job.views || 0;
  const kind = classifyTrafficAgent(userAgent);
  if (kind !== "human") {
    return NextResponse.json({ views: currentViews, skipped: kind });
  }
  const referrer = body.referrer || request.headers.get("referer") || "";
  const path = body.path || "";
  const source =
    body.source ||
    classifyListingSource({
      path,
      referrer,
      utm: path.includes("utm_source=")
        ? new URLSearchParams(path.split("?")[1] || "").get("utm_source")
        : null,
    });

  if (job.created_by && identity.viewerId && job.created_by === identity.viewerId) {
    return NextResponse.json({ views: currentViews, owner: true });
  }

  if (!identity.viewerId && !identity.fingerprint) {
    return NextResponse.json({ views: currentViews, skipped: true });
  }

  if (identity.viewerId) {
    const { data: recent } = await supabaseAdmin
      .from("job_views")
      .select("id")
      .eq("job_id", job.id)
      .eq("viewer_id", identity.viewerId)
      .limit(1);
    if (recent && recent.length > 0) {
      return NextResponse.json({ views: currentViews, duplicate: true });
    }
  } else if (identity.fingerprint) {
    const { data: recent } = await supabaseAdmin
      .from("job_views")
      .select("id")
      .eq("job_id", job.id)
      .eq("ip_hash", identity.fingerprint)
      .limit(1);
    if (recent && recent.length > 0) {
      return NextResponse.json({ views: currentViews, duplicate: true });
    }
  }

  const nextViews = currentViews + 1;
  let inserted = await supabaseAdmin.from("job_views").insert({
    job_id: job.id,
    viewer_id: identity.viewerId,
    ip_hash: identity.fingerprint,
    user_agent: userAgent || null,
  });
  if (inserted.error && identity.viewerId) {
    inserted = await supabaseAdmin.from("job_views").insert({
      job_id: job.id,
      viewer_id: null,
      ip_hash: identity.fingerprint,
      user_agent: userAgent || null,
    });
  }
  if (inserted.error) {
    return NextResponse.json({ views: currentViews, duplicate: true });
  }
  await supabaseAdmin.from("jobs").update({ views: nextViews }).eq("id", id);
  await supabaseAdmin
    .from("audit_logs")
    .insert({
      action: "view",
      job_id: job.id,
      metadata: {
        views: nextViews,
        source,
        referrer: referrer.slice(0, 240),
        path: path.slice(0, 240),
        sessionId: body.sessionId || null,
        visitorKey: visitorKeyFrom(body.sessionId, ip) || null,
        country: countryFromHeaders(request.headers),
        method: ANALYTICS_METHOD,
        kind,
      },
    })
    .then(() => undefined);

  return NextResponse.json({ views: nextViews });
}
