import { NextResponse } from "next/server";
import { publicBoardModel } from "../../../lib/boardFilterIndex";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";

export const revalidate = 300;

/** The filter catalog, separate from the jobs document so a click can paint the first screen first. */
export async function GET() {
  const catalog = await loadCachedBoardCatalog();
  const model = publicBoardModel(catalog);
  return NextResponse.json(
    { index: model.index, indexMode: model.indexMode },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
