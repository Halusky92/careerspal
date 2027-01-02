import { NextResponse } from "next/server";
import { cronRequestAuthorized } from "@/lib/cronAuth";
import { runPipelineGreenhouse, writeSourcingCronHealth } from "@/lib/sourcing/runGreenhousePipeline";
import { parseSliceMode } from "@/lib/sourcing/pipeline/slice";
import { invalidatePublicBoardIfCatalogMoved } from "@/lib/publicBoardInvalidation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronRequestAuthorized(request)) {
    await writeSourcingCronHealth({
      status: "unauthorized",
      trigger: "cron",
      at: new Date().toISOString(),
    }).catch(() => undefined);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const secretConfigured = Boolean((process.env.CRON_SECRET || "").trim());
  await writeSourcingCronHealth({
    status: "started",
    trigger: "vercel-cron",
    at: startedAt,
    secretConfigured,
  }).catch(() => undefined);

  const mode = parseSliceMode(new URL(request.url).searchParams.get("mode"));
  try {
    const summary = await runPipelineGreenhouse({
      actorId: null,
      trigger: "cron",
      mode,
      maxSources: 1,
      limitRaw: 25,
      limitCandidates: 40,
      includeSalaryEnrichment: mode === "salary",
      includeLogoBackfill: false,
      timeBudgetMs: 45_000,
    });
    await writeSourcingCronHealth({
      status: summary.timed_out ? "partial" : "ok",
      trigger: "vercel-cron",
      startedAt,
      finishedAt: new Date().toISOString(),
      secretConfigured,
      sourcesProcessed: summary.sources_processed,
      published: summary.auto_publish.published,
      rawInserted: summary.raw_inserted,
      timedOut: summary.timed_out,
      failedStep: summary.failed_step,
    }).catch(() => undefined);
    await invalidatePublicBoardIfCatalogMoved().catch(() => undefined);
    return NextResponse.json({ ok: true, mode, done: summary.done, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pipeline failed";
    await writeSourcingCronHealth({
      status: "error",
      trigger: "vercel-cron",
      startedAt,
      finishedAt: new Date().toISOString(),
      secretConfigured,
      error: message,
    }).catch(() => undefined);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
