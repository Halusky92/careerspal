import { NextResponse } from "next/server";
import { ANALYTICS_METHOD } from "../../../../../lib/analyticsMethod";
import { classifyListingSource } from "../../../../../lib/listingTraffic";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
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

  let job: { id: string; matches?: number | null } | null = null;
  let error: { code?: string | null; message?: string | null } | null = null;
  try {
    const result = await supabaseAdmin.from("jobs").select("id,matches").eq("id", id).single();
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

  const userAgent = requestUserAgent(request);
  const kind = classifyTrafficAgent(userAgent);
  if (kind !== "human") {
    return NextResponse.json({ applyClicks: job.matches || 0, skipped: kind });
  }

  const referrer = body.referrer || request.headers.get("referer") || "";
  const path = body.path || "";
  const ip = clientIpFromRequest(request);
  const source =
    body.source ||
    classifyListingSource({
      path,
      referrer,
      utm: path.includes("utm_source=")
        ? new URLSearchParams(path.split("?")[1] || "").get("utm_source")
        : null,
    });

  const nextMatches = (job.matches || 0) + 1;
  await supabaseAdmin.from("jobs").update({ matches: nextMatches }).eq("id", id);
  await supabaseAdmin.from("job_matches").insert({
    job_id: job.id,
    score: null,
  }).then(() => undefined);
  await supabaseAdmin.from("audit_logs").insert({
    action: "apply_click",
    job_id: job.id,
    metadata: {
      applyClicks: nextMatches,
      matches: nextMatches,
      source,
      referrer: referrer.slice(0, 240),
      path: path.slice(0, 240),
      sessionId: body.sessionId || null,
      visitorKey: visitorKeyFrom(body.sessionId, ip) || null,
      country: countryFromHeaders(request.headers),
      method: ANALYTICS_METHOD,
      kind,
    },
  });

  return NextResponse.json({ applyClicks: nextMatches, matches: nextMatches });
}
