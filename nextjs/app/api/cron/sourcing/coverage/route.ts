import { NextResponse } from "next/server";
import { cronRequestAuthorized } from "@/lib/cronAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { parseCoverageTrigger } from "@/lib/sourcing/boardCoverage";
import { recordBoardCoverage } from "@/lib/sourcing/boardCoverageLoad";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  if (!cronRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  const trigger = parseCoverageTrigger(new URL(request.url).searchParams.get("trigger"));
  try {
    const coverage = await recordBoardCoverage(supabaseAdmin, { trigger });
    return NextResponse.json({ ok: true, coverage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Coverage failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
