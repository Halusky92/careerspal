import { NextResponse } from "next/server";
import { publicListTierFromRequest } from "../../../../lib/boardAccessServer";
import { BOARD_FIRST_PAINT, cardsForViewer } from "../../../../lib/boardFilterIndex";
import { publicBoardCacheControl, requestHasCookie } from "../../../../lib/boardListQuery";
import { loadCachedBoardCatalog } from "../../../../lib/publicBoardCatalog";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

/** One visible page of cards by id. Used when the embedded index no longer carries logos. */
export async function GET(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }
  const raw = new URL(request.url).searchParams.get("ids") || "";
  const ids = raw
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && id.length <= 80)
    .slice(0, BOARD_FIRST_PAINT);
  const tier = await publicListTierFromRequest(request);
  const jobs = cardsForViewer(await loadCachedBoardCatalog(), ids, tier);
  return NextResponse.json(
    { jobs },
    {
      headers: {
        "Cache-Control": publicBoardCacheControl({
          tier,
          hasCookie: requestHasCookie(request),
          personalized: false,
        }),
        Vary: "Cookie, Authorization",
      },
    },
  );
}
