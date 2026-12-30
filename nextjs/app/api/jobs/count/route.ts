import { NextResponse } from "next/server";
import {
  loadPublicBoardCountGeneration,
  PUBLIC_BOARD_COUNT_CACHE_CONTROL,
} from "../../../../lib/publicBoardCounts";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "published";
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  if (status === "published") {
    const stats = await loadPublicBoardCountGeneration();
    return NextResponse.json(
      { count: stats.active, companies: stats.companies, generation: stats.generation },
      { headers: { "Cache-Control": PUBLIC_BOARD_COUNT_CACHE_CONTROL } },
    );
  }
  const { count } = await supabaseAdmin
    .from("jobs")
    .select("*", { count: "exact", head: true })
    .eq("status", status);
  return NextResponse.json(
    { count: count || 0 },
    { headers: { "Cache-Control": PUBLIC_BOARD_COUNT_CACHE_CONTROL } },
  );
}
