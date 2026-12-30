import { NextResponse } from "next/server";
import {
  loadPublicBoardCountGeneration,
  PUBLIC_BOARD_COUNT_CACHE_CONTROL,
} from "../../../../lib/publicBoardCounts";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export async function GET() {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const [header, employers, candidates, saved] = await Promise.all([
    loadPublicBoardCountGeneration(),
    supabaseAdmin.from("profiles").select("*", { count: "exact", head: true }).eq("role", "employer"),
    supabaseAdmin.from("profiles").select("*", { count: "exact", head: true }).eq("role", "candidate"),
    supabaseAdmin.from("saved_jobs").select("*", { count: "exact", head: true }),
  ]);

  return NextResponse.json(
    {
      jobs: header.active,
      companies: header.companies,
      generation: header.generation,
      employers: employers.count || 0,
      candidates: candidates.count || 0,
      saved: saved.count || 0,
    },
    { headers: { "Cache-Control": PUBLIC_BOARD_COUNT_CACHE_CONTROL } },
  );
}
