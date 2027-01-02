import { NextResponse } from "next/server";
import { cronRequestAuthorized } from "@/lib/cronAuth";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { runDailyDisabledSourceClose } from "@/lib/sourcing/disabledCloseDay";
import { invalidatePublicBoardIfCatalogMoved } from "@/lib/publicBoardInvalidation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  if (!cronRequestAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  try {
    const result = await runDailyDisabledSourceClose(supabaseAdmin, { deadline: Date.now() + 45_000 });
    if (result.action !== "skip") await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);
    return NextResponse.json({ ok: true, ...result, skipped: result.action === "skip" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Disabled close failed" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
