import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { mapSupabaseJob, SupabaseJobRow } from "../../../../lib/supabaseJobs";
import { isOnNicheJob } from "../../../../lib/nicheScope";
import { applyLiveBoardFilter } from "../../../../lib/liveBoard";
import { publicListTierFromRequest } from "../../../../lib/boardAccessServer";
import { listingsForViewer } from "../../../../lib/listingWindow";
import { omitPublicApplyUrl } from "../../../../lib/applyAccess";
import { cappedListTake } from "../../../../lib/publicJobBoard";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit") || "6");
  const requested = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 20) : 6;
  const tier = await publicListTierFromRequest(request);
  const take = cappedListTake(tier, requested);
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const { data } = await applyLiveBoardFilter(
    supabaseAdmin
      .from("jobs")
      .select(
        "id,title,description,location,remote_policy,type,salary,posted_at_text,timestamp,published_at,created_at,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,views,matches,companies(name,slug,logo_url,website,description,verified)",
      )
      .eq("status", "published")
      .in("plan_type", ["Elite Managed", "Featured Pro"]),
  )
    .order("timestamp", { ascending: false })
    .limit(40);

  return NextResponse.json(
    { jobs: listingsForViewer(((data as SupabaseJobRow[]) || []).map(mapSupabaseJob).filter((job) => isOnNicheJob(job)), tier).slice(0, take).map(omitPublicApplyUrl) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
