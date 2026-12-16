import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { getSupabaseProfile } from "../../../lib/supabaseServerAuth";
import {
  companySaveIsPaid,
  FREE_COMPANY_SAVE_LIMIT,
  isCompanySlug,
  normalizeCompanySlug,
} from "../../../lib/savedCompanies";

async function followerIsPaid(userId: string, role: string) {
  if (!supabaseAdmin) return false;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("role, board_premium_until, stripe_subscription_status")
    .eq("id", userId)
    .maybeSingle();
  return companySaveIsPaid({
    role: data?.role || role,
    premiumUntil: data?.board_premium_until,
    subscriptionStatus: data?.stripe_subscription_status,
  });
}

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const [{ data, error }, paid] = await Promise.all([
    supabaseAdmin
      .from("saved_companies")
      .select("company_slug, created_at")
      .eq("user_id", auth.profile.id)
      .order("created_at", { ascending: false })
      .range(0, 999),
    followerIsPaid(auth.profile.id, auth.profile.role),
  ]);
  if (error) {
    return NextResponse.json({ error: "Could not load followed companies." }, { status: 500 });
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
      paid,
      limit: paid ? null : FREE_COMPANY_SAVE_LIMIT,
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

  const { data: existingRows, error: existingError } = await supabaseAdmin
    .from("saved_companies")
    .select("company_slug")
    .eq("user_id", auth.profile.id);
  if (existingError) {
    return NextResponse.json({ error: "Could not save this company." }, { status: 500 });
  }
  const alreadySaved = (existingRows || []).some((row) => row.company_slug === slug);
  const paid = await followerIsPaid(auth.profile.id, auth.profile.role);
  if (!alreadySaved && !paid && (existingRows || []).length >= FREE_COMPANY_SAVE_LIMIT) {
    return NextResponse.json(
      {
        error: "A free account can save 1 to 3 companies.",
        code: "company_limit",
        upgrade: "/upgrade",
      },
      { status: 403 },
    );
  }

  const { data: saved, error } = await supabaseAdmin
    .from("saved_companies")
    .upsert({ user_id: auth.profile.id, company_slug: slug }, { onConflict: "user_id,company_slug" })
    .select("user_id, company_slug, created_at")
    .single();
  if (error) {
    return NextResponse.json({ error: "Could not save this company." }, { status: 500 });
  }
  return NextResponse.json({ savedCompany: saved }, { status: 201 });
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

  await supabaseAdmin.from("saved_companies").delete().eq("user_id", auth.profile.id).eq("company_slug", slug);
  return NextResponse.json({ success: true });
}
