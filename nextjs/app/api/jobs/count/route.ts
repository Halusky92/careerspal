import { NextResponse } from "next/server";
import { loadPublicBoardHeaderStats } from "../../../../lib/publicBoardCounts";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "published";
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  if (status === "published") {
    const stats = await loadPublicBoardHeaderStats();
    return NextResponse.json(
      { count: stats.active },
      { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } },
    );
  }
  const { count } = await supabaseAdmin
    .from("jobs")
    .select("*", { count: "exact", head: true })
    .eq("status", status);
  return NextResponse.json(
    { count: count || 0 },
    { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } },
  );
}
