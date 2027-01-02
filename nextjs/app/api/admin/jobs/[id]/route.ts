import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { mapSupabaseJob, SupabaseJobRow } from "../../../../../lib/supabaseJobs";
import { getSupabaseProfile } from "../../../../../lib/supabaseServerAuth";
import { formatEmployerSalaryForStorage } from "../../../../../lib/formatSalary";
import { waitingPublishDecision, waitingPublishPatch } from "../../../../../lib/adminPendingJobs";
import { invalidatePublicBoardIfCatalogMoved } from "../../../../../lib/publicBoardInvalidation";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json()) as {
    status?: string;
    title?: string;
    description?: string;
    location?: string;
    remotePolicy?: string;
    type?: string;
    salary?: string;
    applyUrl?: string;
    companyWebsite?: string;
    keywords?: string;
  };

  const selectWithOrigin =
    "id,status,title,category,description,origin,apply_url,stripe_payment_status,plan_price,plan_type,created_by,published_at";
  const selectFallback =
    "id,status,title,category,description,apply_url,stripe_payment_status,plan_price,plan_type,created_by,published_at";
  const first = await supabaseAdmin.from("jobs").select(selectWithOrigin).eq("id", id).single();
  const existing =
    first.error && /origin/i.test(first.error.message || "")
      ? (await supabaseAdmin.from("jobs").select(selectFallback).eq("id", id).single()).data
      : first.data;
  if (!existing) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const allowedStatuses = new Set(["draft", "published", "paused", "private", "invite_only", "pending_review", "closed", "archived"]);
  if (body.status && !allowedStatuses.has(body.status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};
  if (typeof body.title === "string") updateData.title = body.title;
  if (typeof body.description === "string") updateData.description = body.description;
  if (typeof body.location === "string") updateData.location = body.location;
  if (typeof body.remotePolicy === "string") updateData.remote_policy = body.remotePolicy;
  if (typeof body.type === "string") updateData.type = body.type;
  if (typeof body.salary === "string") {
    updateData.salary = formatEmployerSalaryForStorage(body.salary);
    updateData.salary_currency = "USD";
  }
  if (typeof body.applyUrl === "string") updateData.apply_url = body.applyUrl;
  if (typeof body.companyWebsite === "string") updateData.company_website = body.companyWebsite;
  if (typeof body.keywords === "string") updateData.keywords = body.keywords;

  if (body.status) {
    if (body.status === "published") {
      const row = existing as {
        id: string;
        title?: string | null;
        category?: string | null;
        description?: string | null;
        origin?: string | null;
        apply_url?: string | null;
        stripe_payment_status?: string | null;
        plan_price?: number | null;
        plan_type?: string | null;
        created_by?: string | null;
        published_at?: string | null;
      };
      const decision = waitingPublishDecision(
        {
          ...row,
          title: typeof body.title === "string" ? body.title : row.title,
          description: typeof body.description === "string" ? body.description : row.description,
        },
        auth.profile.id,
      );
      if (!decision.ok) {
        return NextResponse.json({ error: decision.error }, { status: 400 });
      }
    }
    updateData.status = body.status;
    if (body.status === "published" && existing.status !== "published") {
      Object.assign(updateData, waitingPublishPatch(existing as { published_at?: string | null; plan_type?: string | null; plan_price?: number | null }));
    }
  }

  if (Object.keys(updateData).length === 0) {
    return NextResponse.json({ error: "Missing update fields." }, { status: 400 });
  }

  const { data: updated } = await supabaseAdmin
    .from("jobs")
    .update(updateData)
    .eq("id", id)
    .select(
      "id,title,description,location,remote_policy,type,salary,posted_at_text,timestamp,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,views,matches,stripe_payment_status,stripe_session_id,company_id,origin,companies(name,logo_url,website,description)",
    )
    .single();

  const profileId = auth.profile.id;
  await supabaseAdmin.from("audit_logs").insert({
    action: body.status ? "status_updated" : "job_updated",
    job_id: updated?.id || id,
    actor_id: profileId || null,
    metadata: body.status ? { status: body.status, previousStatus: existing.status } : { fields: Object.keys(updateData) },
  });

  await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);

  return NextResponse.json({ job: updated ? mapSupabaseJob(updated as SupabaseJobRow) : null });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const auth = await getSupabaseProfile(request);
  if (auth?.profile?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  await supabaseAdmin.from("jobs").delete().eq("id", id);
  await supabaseAdmin.from("audit_logs").insert({
    action: "job_deleted",
    job_id: id,
    actor_id: auth.profile.id || null,
  });
  await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);

  return NextResponse.json({ success: true });
}
