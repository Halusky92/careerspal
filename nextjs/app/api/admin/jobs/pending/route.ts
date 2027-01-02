import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { deleteWaitingJobs, publishWaitingJobs } from "../../../../../lib/adminPendingJobs";
import { invalidatePublicBoardIfCatalogMoved } from "../../../../../lib/publicBoardInvalidation";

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

  const body = (await request.json().catch(() => ({}))) as { action?: string };
  if (body.action !== "publish" && body.action !== "delete") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  try {
    if (body.action === "publish") {
      const result = await publishWaitingJobs(supabaseAdmin, auth.profile.id);
      if (result.published > 0) await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);
      return NextResponse.json({ ok: true, ...result });
    }
    const result = await deleteWaitingJobs(supabaseAdmin, auth.profile.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Action failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
