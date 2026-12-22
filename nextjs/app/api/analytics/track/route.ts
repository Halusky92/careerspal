import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { readTrackBody } from "../../../../lib/analyticsPayload";
import { ANALYTICS_METHOD } from "../../../../lib/analyticsMethod";
import { checkRateLimit } from "../../../../lib/rateLimit";
import { rememberSiteVisitor } from "../../../../lib/siteVisitors";
import {
  classifyTrafficAgent,
  classifyVisitSource,
  clientIpFromRequest,
  countryFromHeaders,
  hashAnalyticsValue,
  requestUserAgent,
  visitorKeyFrom,
} from "../../../../lib/visitClassify";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const payload = readTrackBody(await request.text());
  if (!payload) return NextResponse.json({ ok: true, skipped: "empty" });

  const ua = requestUserAgent(request);
  const kind = classifyTrafficAgent(ua);
  if (kind !== "human") {
    return NextResponse.json({ ok: true, skipped: kind });
  }

  const ip = clientIpFromRequest(request);
  const limiter = checkRateLimit(`analytics:${hashAnalyticsValue(ip).slice(0, 16)}`, { windowMs: 60_000, max: 60 });
  if (!limiter.allowed) {
    return NextResponse.json({ ok: true, skipped: "rate" });
  }

  const visitorKey = visitorKeyFrom(payload.sessionId, ip);
  const ipHash = hashAnalyticsValue(`i:${ip}`);
  const country = countryFromHeaders(request.headers);
  const source = classifyVisitSource({
    referrer: payload.referrer,
    utmSource: payload.utmSource,
    utmMedium: payload.utmMedium,
  });

  if (payload.event === "page_view" && visitorKey) {
    await rememberSiteVisitor({ visitorKey, source, country });
  }

  await supabaseAdmin.from("audit_logs").insert({
    action: payload.event,
    metadata: {
      path: payload.path,
      referrer: payload.referrer,
      sessionId: payload.sessionId || null,
      visitorKey: visitorKey || null,
      ipHash,
      country,
      source,
      utmSource: payload.utmSource || null,
      utmMedium: payload.utmMedium || null,
      utmCampaign: payload.utmCampaign || null,
      method: ANALYTICS_METHOD,
      kind,
      extra: payload.extra,
    },
  });

  return NextResponse.json({ ok: true });
}
