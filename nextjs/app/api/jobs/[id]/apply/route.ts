import { NextResponse } from "next/server";
import { applyLinkReady } from "../../../../../lib/applyGate";
import { decideApplyAccess } from "../../../../../lib/applyAccess";
import { tierForPublicList } from "../../../../../lib/boardAccess";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import {
  APPLY_CLOSED_NOTICE,
  APPLY_LOOKUP_UNAVAILABLE_NOTICE,
  JOB_LOOKUP_UNAVAILABLE_STATUS,
  applyJobLookupFailure,
  classifyJobRowLookup,
  lookupErrorFromUnknown,
} from "../../../../../lib/jobs/publicJobLookup";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const jobId = (id || "").trim();
  if (!jobId) {
    return NextResponse.json({ notice: APPLY_CLOSED_NOTICE }, { status: 404 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json(
      { notice: APPLY_LOOKUP_UNAVAILABLE_NOTICE },
      { status: JOB_LOOKUP_UNAVAILABLE_STATUS },
    );
  }

  let data: { id?: string | null; status?: string | null; apply_url?: string | null } | null = null;
  let error: { code?: string | null; message?: string | null } | null = null;
  try {
    // apply_url is not granted to anon or authenticated. The service role reads it
    // here, and the URL is returned only after decideApplyAccess allows Premium.
    const result = await supabaseAdmin.from("jobs").select("id,status,apply_url").eq("id", jobId).maybeSingle();
    data = result.data;
    error = result.error;
  } catch (caught) {
    error = lookupErrorFromUnknown(caught);
  }

  const lookupFailure = applyJobLookupFailure({
    lookup: classifyJobRowLookup({ data, error }),
    status: data?.status,
  });
  if (lookupFailure) {
    return NextResponse.json({ notice: lookupFailure.notice }, { status: lookupFailure.status });
  }

  const auth = await getSupabaseProfile(request);
  let tier: "guest" | "registered" | "paid" = "guest";
  if (auth?.profile) {
    const { data: billing } = await supabaseAdmin
      .from("profiles")
      .select("role,board_premium_until,stripe_subscription_status")
      .eq("id", auth.profile.id)
      .maybeSingle();
    tier = tierForPublicList({
      signedIn: true,
      role: billing?.role || auth.profile.role,
      premiumUntil: billing?.board_premium_until,
      subscriptionStatus: billing?.stripe_subscription_status,
    });
  }

  const decision = decideApplyAccess({
    found: Boolean(data?.id),
    status: data?.status,
    tier,
    applyReady: applyLinkReady(data?.apply_url),
  });

  if (decision.kind === "missing" || decision.kind === "closed") {
    return NextResponse.json({ notice: APPLY_CLOSED_NOTICE }, { status: decision.kind === "missing" ? 404 : 410 });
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
