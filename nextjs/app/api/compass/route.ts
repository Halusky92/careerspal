import { NextResponse } from "next/server";
import { toBoardCard } from "../../../lib/boardListQuery";
import {
  COMPASS_FETCH_MAX,
  compassAnswersFromParams,
  compassMatchJobs,
  compassPayCount,
  compassPlacesFromJobs,
} from "../../../lib/compass";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  let jobs;
  try {
    jobs = await loadCachedBoardCatalog();
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const url = new URL(request.url);
  const view = url.searchParams.get("view") || "matches";
  const answers = compassAnswersFromParams(url.searchParams);

  if (view === "catalog") {
    return NextResponse.json(
      { jobs: jobs.map((job) => toBoardCard(job)) },
      { headers: { "Cache-Control": "private, max-age=60" } },
    );
  }

  if (view === "places") {
    return NextResponse.json(
      { places: compassPlacesFromJobs(jobs) },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } },
    );
  }

  if (view === "pay") {
    return NextResponse.json(
      { count: compassPayCount(jobs, answers.salaryMin) },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } },
    );
  }

  const matched = compassMatchJobs(jobs, answers);
  const limitRaw = Number(url.searchParams.get("limit") || "3");
  const limit = Number.isFinite(limitRaw) ? Math.min(COMPASS_FETCH_MAX, Math.max(1, Math.floor(limitRaw))) : 3;
  return NextResponse.json(
    {
      total: matched.length,
      jobs: matched.slice(0, limit).map((job) => toBoardCard(job)),
    },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } },
  );
}
