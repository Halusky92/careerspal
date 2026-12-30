import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  const { ensureSeedSourcingBoards } = await import("../lib/sourcing/seedBoards");
  const { ingestGreenhouseRawJobs } = await import("../lib/sourcing/pipeline/greenhouseSteps");
  const { ingestAshbyRawJobs, ingestLeverRawJobs, ingestSmartRecruitersRawJobs, ingestWorkableRawJobs } = await import("../lib/sourcing/pipeline/atsIngest");
  const { PUBLIC_ATS_SOURCE_TYPES } = await import("../lib/sourcing/config");
  const {
    normalizeGreenhouseRawJobsToCandidates,
    evaluateCandidates,
    autoPublishEligibleCandidates,
  } = await import("../lib/sourcing/pipeline/greenhouseSteps");
  const { enrichCandidatesSalaryBulk } = await import("../lib/sourcing/pipeline/salaryEnrichment");
  const { applyEveningAuditHolds, closeConfirmedGoneJobs, closeDisabledSourcePublishedJobs, closeJobsMissingFromBoard, closeUnlinkedConfirmedGoneJobs } = await import("../lib/sourcing/pipeline/closeMissingJobs");
  const { syncPublishedSourcedJobs } = await import("../lib/sourcing/pipeline/syncPublishedJobs");
  const { backfillMissingCompanyLogos, backfillRecentPublishedLogos } = await import("../lib/sourcing/backfillCompanyLogos");

  if (!supabaseAdmin) throw new Error("Supabase not configured.");
  const onlyIds = (process.env.SOURCING_ONLY || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  await ensureSeedSourcingBoards(supabaseAdmin, onlyIds.length ? { identifiers: onlyIds } : undefined);

  const { data: sources, error } = await supabaseAdmin
    .from("sourcing_sources")
    .select("id,source_type,validation_state,enabled,ats_identifier")
    .in("source_type", [...PUBLIC_ATS_SOURCE_TYPES])
    .eq("validation_state", "allowed")
    .eq("enabled", true);

  if (error) throw error;
  const only = new Set(onlyIds.map((s) => s.toLowerCase()));
  const eligible = (sources || []).filter((s) => {
    if (!(s.enabled && s.validation_state === "allowed")) return false;
    if (only.size === 0) return true;
    return only.has(String(s.ats_identifier || "").toLowerCase());
  });
  console.log(`sources=${eligible.length}`);
  const closeSignals: Array<{ sourceId: string; status?: string | null; incomplete?: boolean; externalIds?: string[] }> = [];

  const skipIngest = process.env.SOURCING_SKIP_INGEST === "1";
  const batch = Math.min(500, Math.max(80, Number(process.env.SOURCING_LIMIT) || 250));
  const refreshIds = (process.env.SOURCING_EXTERNAL_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  for (const s of eligible) {
    const type = (s.source_type || "").toLowerCase();
    const ingest = skipIngest
      ? { ran: 0, results: [] as Array<{ fetchedCount?: number; insertedCount?: number }> }
      : type === "ashby"
        ? await ingestAshbyRawJobs(supabaseAdmin, { sourceId: s.id, refreshExternalIds: refreshIds })
        : type === "lever"
          ? await ingestLeverRawJobs(supabaseAdmin, { sourceId: s.id })
          : type === "smartrecruiters"
            ? await ingestSmartRecruitersRawJobs(supabaseAdmin, { sourceId: s.id })
            : type === "workable"
              ? await ingestWorkableRawJobs(supabaseAdmin, { sourceId: s.id })
              : await ingestGreenhouseRawJobs(supabaseAdmin, { sourceId: s.id, refreshExternalIds: refreshIds });
    for (const result of ingest.results || []) {
      await closeJobsMissingFromBoard(supabaseAdmin, result);
      await closeConfirmedGoneJobs(supabaseAdmin, result);
    }
    closeSignals.push(...((ingest.results || []) as Array<{ sourceId: string; status?: string | null; incomplete?: boolean; externalIds?: string[] }>));
    const norm = await normalizeGreenhouseRawJobsToCandidates(supabaseAdmin, { sourceId: s.id, limit: batch, scanLimit: 4000 });
    await syncPublishedSourcedJobs(supabaseAdmin, { sourceId: s.id, limit: 200 });
    const ev = await evaluateCandidates(supabaseAdmin, { sourceId: s.id, limit: batch });
    const sal = await enrichCandidatesSalaryBulk(supabaseAdmin, {
      sourceId: s.id,
      limit: 12,
      concurrency: 2,
      cooldownHours: 24,
      scanLimit: 120,
    });
    const pub = await autoPublishEligibleCandidates(supabaseAdmin, { actorId: null, sourceId: s.id, limit: batch });
    const reparsed =
      refreshIds.length === 0
        ? null
        : {
            norm: await normalizeGreenhouseRawJobsToCandidates(supabaseAdmin, {
              sourceId: s.id,
              limit: batch,
              reparseExternalIds: refreshIds,
            }),
            ev: await evaluateCandidates(supabaseAdmin, { sourceId: s.id, limit: batch, externalJobIds: refreshIds }),
            pub: await autoPublishEligibleCandidates(supabaseAdmin, {
              actorId: null,
              sourceId: s.id,
              limit: batch,
              externalJobIds: refreshIds,
            }),
          };
    console.log(
      JSON.stringify({
        id: s.id,
        identifier: s.ats_identifier,
        type,
        ingest: { ran: ingest.ran, fetched: ingest.results?.[0]?.fetchedCount, inserted: ingest.results?.[0]?.insertedCount },
        norm,
        ev,
        sal: { updated: sal.updated, attempted: sal.attempted },
        pub: { processed: pub.processed, published: pub.published, skipped: pub.skipped, failed: pub.failed, results: pub.results },
        reparsed: reparsed
          ? {
              norm: reparsed.norm,
              ev: reparsed.ev,
              pub: {
                processed: reparsed.pub.processed,
                published: reparsed.pub.published,
                skipped: reparsed.pub.skipped,
                failed: reparsed.pub.failed,
                results: reparsed.pub.results,
              },
            }
          : null,
      }),
    );
  }

  await closeUnlinkedConfirmedGoneJobs(supabaseAdmin, closeSignals);
  await closeDisabledSourcePublishedJobs(supabaseAdmin);

  const holds = await applyEveningAuditHolds(supabaseAdmin);
  console.log("eveningAuditHolds", holds);

  const logos = await backfillMissingCompanyLogos(supabaseAdmin, 80);
  const marks = await backfillRecentPublishedLogos(supabaseAdmin, { fetchLimit: 40 });
  console.log("logos", logos, marks);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
