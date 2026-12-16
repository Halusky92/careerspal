import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../lib/supabaseServerAuth";
import { relationMissing } from "../../../lib/companyAccessDb";
import { publicListTierFromRequest } from "../../../lib/boardAccessServer";
import { FREE_SAVED_COMPANIES, isCompanySlug, normalizeCompanySlug } from "../../../lib/savedCompanies";

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const { data, error } = await supabaseAdmin
    .from("saved_companies")
    .select("company_slug, created_at")
    .eq("user_id", auth.profile.id)
    .order("created_at", { ascending: false })
    .range(0, 999);
  if (error && relationMissing(error)) {
    return NextResponse.json(
      { savedCompanies: [], storage: "missing" },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" } },
    );
  }
  const rows = data || [];
  const slugs = rows.map((row) => row.company_slug).filter((slug): slug is string => Boolean(slug));
  const names = new Map<string, string>();
  if (slugs.length) {
    const { data: companies } = await supabaseAdmin.from("companies").select("slug, name").in("slug", slugs);
    for (const company of companies || []) {
      if (company.slug && company.name) names.set(company.slug, company.name);
    }
  }

  return NextResponse.json(
    {
      savedCompanies: rows.map((row) => ({
        slug: row.company_slug,
        name: names.get(row.company_slug) || "",
        createdAt: row.created_at,
      })),
    },
    { headers: { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" } },
  );
}

export async function POST(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json()) as { slug?: string };
  const slug = normalizeCompanySlug(body.slug || "");
  if (!isCompanySlug(slug)) {
    return NextResponse.json({ error: "Missing company." }, { status: 400 });
  }

  const existing = await supabaseAdmin
    .from("saved_companies")
    .select("company_slug")
    .eq("user_id", auth.profile.id)
    .eq("company_slug", slug)
    .maybeSingle();
  if (existing.error && relationMissing(existing.error)) {
    return NextResponse.json({ savedCompany: { company_slug: slug }, stored: false, storage: "missing" });
  }

  const tier = await publicListTierFromRequest(request);
  if (!existing.data && tier !== "paid") {
    const counted = await supabaseAdmin
      .from("saved_companies")
      .select("company_slug", { count: "exact", head: true })
      .eq("user_id", auth.profile.id);
    if (counted.error && relationMissing(counted.error)) {
      return NextResponse.json({ savedCompany: { company_slug: slug }, stored: false, storage: "missing" });
    }
    if ((counted.count || 0) >= FREE_SAVED_COMPANIES) {
      return NextResponse.json(
        { error: "A free account follows 1 to 3 companies.", upgrade: true, cap: FREE_SAVED_COMPANIES },
        { status: 403 },
      );
    }
  }

  const { data: saved, error } = await supabaseAdmin
    .from("saved_companies")
    .upsert({ user_id: auth.profile.id, company_slug: slug }, { onConflict: "user_id,company_slug" })
    .select("user_id, company_slug, created_at")
    .single();
  if (error) {
    if (relationMissing(error)) {
      return NextResponse.json({ savedCompany: { company_slug: slug }, stored: false, storage: "missing" });
    }
    return NextResponse.json({ error: "Could not save this company." }, { status: 500 });
  }
  return NextResponse.json({ savedCompany: saved, stored: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json()) as { slug?: string };
  const slug = normalizeCompanySlug(body.slug || "");
  if (!isCompanySlug(slug)) {
    return NextResponse.json({ error: "Missing company." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("saved_companies").delete().eq("user_id", auth.profile.id).eq("company_slug", slug);
  if (error && relationMissing(error)) {
    return NextResponse.json({ success: true, stored: false, storage: "missing" });
  }
  return NextResponse.json({ success: true, stored: true });
}
