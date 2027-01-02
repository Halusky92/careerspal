import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { requalifyPublishedSourcedJobs } from "../../../../../lib/sourcing/pipeline/requalifyPublishedJobs";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    sourceId?: string;
    limit?: number;
    apply?: boolean;
    afterId?: string;
    pageSize?: number;
  };
  try {
    const out = await requalifyPublishedSourcedJobs(supabaseAdmin, {
      sourceId: body.sourceId,
      limit: body.limit,
      apply: body.apply === true,
      afterId: body.afterId,
      pageSize: body.pageSize,
      timeBudgetMs: body.apply === true ? 45_000 : undefined,
    });
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Re-qualification failed." }, { status: 500 });
  }
}
