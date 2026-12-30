import { NextResponse } from "next/server";
import { publicListTierFromRequest } from "../../../../lib/boardAccessServer";
import { visibleDescriptionIds } from "../../../../lib/boardFilterIndex";
import { BOARD_INDEX_REVALIDATE_SECONDS, requestHasCookie } from "../../../../lib/boardListQuery";
import { descriptionMatchIds, loadCachedBoardCatalog } from "../../../../lib/publicBoardCatalog";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

/** Ids whose posting body matches. The response never includes a role this viewer cannot see. */
export async function GET(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const query = new URL(request.url).searchParams.get("q") || "";
  const tier = await publicListTierFromRequest(request);
  const ids = visibleDescriptionIds(await loadCachedBoardCatalog(), await descriptionMatchIds(query), tier);
  const personalized = tier === "paid" || requestHasCookie(request);
  const cache = personalized
    ? "private, no-store"
    : `public, max-age=0, s-maxage=${BOARD_INDEX_REVALIDATE_SECONDS}, stale-while-revalidate=${BOARD_INDEX_REVALIDATE_SECONDS}`;
  return NextResponse.json(
    { ids },
    { headers: { "Cache-Control": cache, Vary: "Cookie, Authorization" } },
  );
}
