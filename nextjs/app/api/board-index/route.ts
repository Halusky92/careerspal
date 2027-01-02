import { NextResponse } from "next/server";
import { publicBoardModel } from "../../../lib/boardFilterIndex";
import { publicBoardHeaderStats } from "../../../lib/boardStrip";
import { loadPublicBoardCountGeneration, loadPublicCatalogJobs, PUBLIC_BOARD_COUNT_CACHE_CONTROL } from "../../../lib/publicBoardCounts";

export const revalidate = 300;

/** The filter catalog, separate from the jobs document so a click can paint the first screen first. */
export async function GET() {
  const catalog = await loadPublicCatalogJobs();
  const model = publicBoardModel(catalog);
  const header = await loadPublicBoardCountGeneration(Date.now(), async () => catalog);
  const stats = publicBoardHeaderStats(catalog);
  return NextResponse.json(
    {
      index: model.index,
      indexMode: model.indexMode,
      active: stats.active,
      companies: stats.companies,
      generation: header.generation,
    },
    {
      headers: {
        "Cache-Control": PUBLIC_BOARD_COUNT_CACHE_CONTROL,
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
