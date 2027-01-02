import { NextResponse } from "next/server";
import { Job } from "../../../types";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { mapSupabaseJob, SupabaseJobRow } from "../../../lib/supabaseJobs";
import { getSupabaseProfile } from "../../../lib/supabaseServerAuth";
import { isOnNicheJob, NICHE_REJECT_MESSAGE } from "../../../lib/nicheScope";
import { formatSalaryForStorage } from "../../../lib/formatSalary";
import { publicListTierFromRequest } from "../../../lib/boardAccessServer";
import { listingsForViewer } from "../../../lib/listingWindow";
import { omitPublicApplyUrl } from "../../../lib/applyAccess";
import { boardCap, lockedBoardPreviews, PAID_JOBS_PAGE_MAX } from "../../../lib/boardAccess";
import { publicBoardHeaderStats } from "../../../lib/boardStrip";
import { categoryCountsForJobs } from "../../../lib/categories";
import {
  matchPublicBoard,
  filtersFromSearchParams,
  pageBoard,
  boardFacets,
  publicBoardCacheControl,
  requestHasCookie,
  SAVED_FILTER_MAX,
} from "../../../lib/boardListQuery";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { logMatchTrace } from "../../../lib/matchTrace";
import { invalidatePublicBoardIfCatalogMoved } from "../../../lib/publicBoardInvalidation";

const isValidApplyUrl = (value: string) => {
  if (value === "#" || value.startsWith("/")) return true;
  if (value.startsWith("mailto:")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export const GET = async (request: Request) => {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit") || "0");
  const skipParam = Number(searchParams.get("skip") || "0");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, PAID_JOBS_PAGE_MAX) : PAID_JOBS_PAGE_MAX;
  const skip = Number.isFinite(skipParam) && skipParam > 0 ? skipParam : 0;
  const requestedStatus = searchParams.get("status");
  const status = requestedStatus === "invite_only" ? "invite_only" : "published";
  const company = searchParams.get("company");
  const type = searchParams.get("type");
  const planType = searchParams.get("planType");
  const remote = searchParams.get("remote");
  if (status === "published") {
    const tier = await publicListTierFromRequest(request);
    const filters = filtersFromSearchParams(searchParams);
    if (remote && filters.workMode === "All" && /remote/i.test(remote)) filters.workMode = "Remote";
    let savedIds = filters.savedIds;
    if (filters.saved) {
      const auth = await getSupabaseProfile(request);
      const profileId = auth?.profile?.id;
      if (profileId) {
        const serverIds: string[] = [];
        for (let from = 0; from < SAVED_FILTER_MAX; from += 1000) {
          const { data } = await supabaseAdmin
            .from("saved_jobs")
            .select("job_id")
            .eq("user_id", profileId)
            .range(from, from + 999);
          const page = (data || []).map((row) => String(row.job_id || "")).filter(Boolean);
          serverIds.push(...page);
          if (page.length < 1000) break;
        }
        savedIds = Array.from(new Set([...serverIds, ...savedIds])).slice(0, SAVED_FILTER_MAX);
      }
    }
    const visible = listingsForViewer(await loadCachedBoardCatalog(), tier);
    const header = publicBoardHeaderStats(visible);
    let pool = visible;
    if (company) {
      const needle = company.toLowerCase();
      pool = pool.filter((job) => (job.company || "").toLowerCase().includes(needle));
    }
    if (planType) pool = pool.filter((job) => (job.planType || "") === planType);
    const applied = { ...filters, savedIds };
    const filtered = matchPublicBoard(pool, applied);
    logMatchTrace(pool, applied);
    const page = pageBoard(filtered, skip, limit);
    const personalized = filters.saved || savedIds.length > 0;
    return NextResponse.json(
      {
        jobs: page.jobs.map(omitPublicApplyUrl),
        total: page.total,
        visible: page.visible,
        access: tier,
        locked: lockedBoardPreviews(filtered, boardCap(tier)),
        companies: header.companies,
        newThisWeek: header.newThisWeek,
        catalogActive: header.active,
        categoryTotals: categoryCountsForJobs(filtered),
        facets: boardFacets(pool, applied),
      },
      {
        headers: {
          "Cache-Control": publicBoardCacheControl({
            tier,
            hasCookie: requestHasCookie(request),
            personalized,
          }),
          Vary: "Cookie, Authorization",
        },
      },
    );
  }
  let query = supabaseAdmin
    .from("jobs")
    .select(
      "id,title,description,location,remote_policy,type,salary,posted_at_text,timestamp,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,views,matches,companies(name,slug,logo_url,website,description,verified)",
      { count: "exact" },
    )
    .eq("status", status)
    .order("timestamp", { ascending: false });
  if (type) query = query.eq("type", type);
  if (planType) query = query.eq("plan_type", planType);
  if (remote) query = query.ilike("remote_policy", `%${remote}%`);
  if (company) query = query.ilike("companies.name", `%${company}%`);
  query = query.range(0, Math.min(limit, 20) - 1);
  const { data } = await query;
  const mapped = (data as SupabaseJobRow[] | null || []).map(mapSupabaseJob).map(omitPublicApplyUrl);
  return NextResponse.json(
    { jobs: mapped, total: mapped.length, access: "guest" },
    { headers: { "Cache-Control": "private, no-store" } },
  );
};

export const POST = async (request: Request) => {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json()) as Partial<Job> & {
    planPrice?: number;
  };

  if (!body.title || !body.company || !body.applyUrl) {
    return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
  }
  if (!isValidApplyUrl(body.applyUrl)) {
    return NextResponse.json({ error: "Invalid applyUrl." }, { status: 400 });
  }

  const allowedStatuses = new Set(["draft", "published", "paused", "private", "invite_only", "pending_review", "closed", "archived"]);
  if (body.status && !allowedStatuses.has(body.status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const status = auth.profile.role === "admin" ? body.status || "draft" : "draft";
  if (
    status === "published" &&
    !isOnNicheJob({ title: body.title, category: body.category, description: body.description })
  ) {
    return NextResponse.json({ error: NICHE_REJECT_MESSAGE }, { status: 400 });
  }
  const timestamp = body.timestamp || (status === "published" ? Date.now() : null);
  const postedAt = body.postedAt || (status === "published" ? "Just now" : "Draft");

  const profileId = auth.profile.id;
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  const { data: company } = await supabaseAdmin
    .from("companies")
    .upsert(
      {
        name: body.company,
        website: body.companyWebsite || null,
        logo_url: body.logo || null,
        description: body.companyDescription || null,
        created_by: profileId,
      },
      { onConflict: "name" },
    )
    .select("id")
    .single();

  const { data: created } = await supabaseAdmin
    .from("jobs")
    .insert({
      title: body.title,
      description: body.description || "",
      location: body.location || "Remote",
      remote_policy: body.remotePolicy || "",
      type: body.type || "Full-time",
      salary: formatSalaryForStorage(body.salary || ""),
      posted_at_text: postedAt,
      timestamp,
      category: body.category || "Operations",
      apply_url: body.applyUrl,
      company_description: body.companyDescription || null,
      company_website: body.companyWebsite || null,
      logo_url: body.logo || null,
      tags: body.tags || [],
      tools: body.tools || [],
      benefits: body.benefits || [],
      keywords: body.keywords || null,
      match_score: body.matchScore || null,
      is_featured: Boolean(body.isFeatured),
      status,
      plan_type: body.planType || null,
      plan_price: body.plan?.price ?? body.planPrice ?? null,
      plan_currency: "USD",
      views: body.views || 0,
      matches: body.matches || 0,
        created_by: profileId,
      company_id: company?.id || null,
      published_at: status === "published" ? new Date().toISOString() : null,
    })
    .select(
      "id,title,description,location,remote_policy,type,salary,posted_at_text,timestamp,category,apply_url,company_description,company_website,logo_url,tags,tools,benefits,keywords,match_score,is_featured,status,plan_type,plan_price,plan_currency,views,matches,companies(name,logo_url,website,description,verified)",
    )
    .single();

  if (!created) {
    return NextResponse.json({ error: "Failed to create job." }, { status: 500 });
  }

  if (status === "published") await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);

  return NextResponse.json({ job: mapSupabaseJob(created as SupabaseJobRow) }, { status: 201 });
};
