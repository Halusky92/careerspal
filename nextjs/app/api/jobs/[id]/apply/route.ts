import { NextResponse } from "next/server";
import { applyLinkReady } from "../../../../../lib/applyGate";
import { decideApplyAccess } from "../../../../../lib/applyAccess";
import { resolveBoardTier } from "../../../../../lib/boardAccess";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const jobId = (id || "").trim();
  if (!jobId || !supabaseAdmin) {
    return NextResponse.json({ notice: "This role is closed." }, { status: 404 });
  }

  const { data } = await supabaseAdmin.from("jobs").select("id,status,apply_url").eq("id", jobId).maybeSingle();
  const auth = await getSupabaseProfile(request);
  let tier: "guest" | "registered" | "paid" = "guest";
  if (auth?.profile) {
    const { data: billing } = await supabaseAdmin
      .from("profiles")
      .select("role,board_premium_until")
      .eq("id", auth.profile.id)
      .maybeSingle();
    tier = resolveBoardTier({
      signedIn: true,
      role: billing?.role || auth.profile.role,
      premiumUntil: billing?.board_premium_until,
    });
  }

  const decision = decideApplyAccess({
    found: Boolean(data?.id),
    status: data?.status,
    tier,
    applyReady: applyLinkReady(data?.apply_url),
  });

  if (decision.kind === "missing" || decision.kind === "closed") {
    return NextResponse.json({ notice: "This role is closed." }, { status: decision.kind === "missing" ? 404 : 410 });
  }
  if (decision.kind === "signup") {
    return NextResponse.json({ next: "signup" }, { status: 401 });
  }
  if (decision.kind === "plan") {
    return NextResponse.json({ next: "plan" }, { status: 402 });
  }
  if (decision.kind === "no_link") {
    return NextResponse.json({ notice: "This role has no apply link." }, { status: 404 });
  }

  return NextResponse.json({ url: String(data?.apply_url || "").trim() });
}
