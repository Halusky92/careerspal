import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { ANALYTICS_METHOD, ANALYTICS_METHOD_DATE, ANALYTICS_METHOD_LABEL } from "../../../../lib/analyticsMethod";
import { uniqueCount, utcDayBounds, type AnalyticsLog } from "../../../../lib/analyticsFunnel";
import { isCurrentAnalyticsMethod } from "../../../../lib/analyticsMethod";

export const runtime = "nodejs";

async function loadAction(action: string, fromIso: string) {
  if (!supabaseAdmin) return null;
  const pageSize = 1000;
  let offset = 0;
  const logs: AnalyticsLog[] = [];
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("audit_logs")
      .select("created_at,metadata")
      .eq("action", action)
      .gte("created_at", fromIso)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return null;
    if (!data || data.length === 0) break;
    logs.push(...(data as AnalyticsLog[]));
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return logs.filter((log) => isCurrentAnalyticsMethod(log.metadata?.method));
}

export async function GET() {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Traffic figures are unavailable." }, { status: 503 });
  }
  const week = utcDayBounds(new Date(), 7);
  const [views, applies] = await Promise.all([loadAction("page_view", week.fromIso), loadAction("apply_click", week.fromIso)]);
  if (!views || !applies) {
    return NextResponse.json({ error: "Traffic figures are unavailable." }, { status: 503 });
  }
  return NextResponse.json(
    {
      method: ANALYTICS_METHOD,
      methodDate: ANALYTICS_METHOD_DATE,
      label: ANALYTICS_METHOD_LABEL,
      weeklyVisitors: uniqueCount(views),
      weeklyApplications: uniqueCount(applies),
      weeklyPageViews: views.length,
      weeklyApplyEvents: applies.length,
    },
    { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=900" } },
  );
}
