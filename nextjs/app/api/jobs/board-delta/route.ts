import { NextResponse } from "next/server";
import { publicListTierFromRequest } from "../../../../lib/boardAccessServer";
import { boardDeltaCacheControl, boardDeltaJobs } from "../../../../lib/boardFilterIndex";
import { loadCachedBoardCatalog } from "../../../../lib/publicBoardCatalog";
import { SAVED_FILTER_MAX } from "../../../../lib/boardListQuery";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

const PRIVATE = {
  "Cache-Control": boardDeltaCacheControl(),
  Vary: "Cookie, Authorization",
};

/** Signed-in board extras. The public catalog is not repeated. Premium roles require a paid session. */
export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile?.id || !supabaseAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: PRIVATE });
  }
  const tier = await publicListTierFromRequest(request);
  if (tier === "guest") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: PRIVATE });
  }
  const savedJobIds: string[] = [];
  for (let from = 0; from < SAVED_FILTER_MAX; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("saved_jobs")
      .select("job_id")
      .eq("user_id", auth.profile.id)
      .range(from, from + 999);
    if (error) break;
    const page = (data || []).map((row) => String(row.job_id || "")).filter(Boolean);
    savedJobIds.push(...page);
    if (page.length < 1000) break;
  }
  const jobs = boardDeltaJobs(await loadCachedBoardCatalog(), tier);
  return NextResponse.json(
    { access: tier, jobs, savedJobIds: savedJobIds.slice(0, SAVED_FILTER_MAX) },
    { headers: PRIVATE },
  );
}
