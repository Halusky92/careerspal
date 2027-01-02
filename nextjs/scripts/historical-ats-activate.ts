/**
 * Lasting activation of Marek-approved Historical ATS boards.
 * Does not publish. Separate from candidate handoff.
 */
import { readFileSync } from "fs";

import { enabledCaseDuplicateTwin, lastingActivationWrite, parseActivationList } from "../lib/historicalAts/activation";
import { activateApprovedBoard } from "../lib/historicalAts/activationApply";
import { officialBoardUrl } from "../lib/historicalAts/identity";
import { historicalActivateEnabled } from "../lib/historicalAts/switches";

async function main() {
  if (!historicalActivateEnabled()) {
    console.log(JSON.stringify({ skipped: true, reason: "HISTORICAL_ATS_ACTIVATE is off" }));
    return;
  }
  const path = process.env.HISTORICAL_ATS_ACTIVATE_LIST || "";
  if (!path) throw new Error("HISTORICAL_ATS_ACTIVATE_LIST is required");
  const boards = parseActivationList(JSON.parse(readFileSync(path, "utf8")));
  if (boards.length === 0) {
    console.log(JSON.stringify({ skipped: true, reason: "activation list is empty" }));
    return;
  }

  const { supabaseAdmin } = await import("../lib/supabaseAdmin");
  if (!supabaseAdmin) throw new Error("Supabase not configured.");

  const results: Array<Record<string, unknown>> = [];
  for (const board of boards) {
    const { data: existingRows, error } = await supabaseAdmin
      .from("sourcing_sources")
      .select("id,enabled,ats_identifier")
      .eq("source_type", board.ats);
    if (error) throw new Error(error.message);
    const rows = (existingRows || []) as Array<{ id: string; enabled?: boolean | null; ats_identifier?: string | null }>;
    const existing = rows.find((row) => (row.ats_identifier || "") === board.slug) || null;
    if (existing?.id) {
      const activation = await activateApprovedBoard(supabaseAdmin, {
        activateEnabled: true,
        sourceId: existing.id,
        ats: board.ats,
        slug: board.slug,
      });
      results.push({
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        action: activation.wrote ? "enabled" : "skipped",
        reason: activation.reason,
        id: existing.id,
      });
      continue;
    }

    if (enabledCaseDuplicateTwin(rows, { sourceId: "", slug: board.slug })) {
      results.push({
        ats: board.ats,
        slug: board.slug,
        region: board.region,
        action: "skipped",
        reason: "case_duplicate",
      });
      continue;
    }

    const displayName = (board.company || board.slug).trim() || board.slug;
    const { data: named, error: namedError } = await supabaseAdmin.from("companies").select("id").eq("name", displayName).maybeSingle();
    if (namedError) throw new Error(namedError.message);
    let companyId = named?.id as string | undefined;
    if (!companyId) {
      const { data: company, error: companyError } = await supabaseAdmin
        .from("companies")
        .insert({ name: displayName, verified: false })
        .select("id")
        .single();
      if (companyError) throw new Error(companyError.message);
      companyId = company.id as string;
    }
    const boardUrl = officialBoardUrl(board.ats, board.slug, board.region);
    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("sourcing_sources")
      .insert({
        display_name: displayName,
        base_url: boardUrl,
        normalized_url: boardUrl.replace(/\/+$/, ""),
        source_type: board.ats,
        ats_identifier: board.slug,
        company_id: companyId,
        ...lastingActivationWrite(),
      })
      .select("id")
      .single();
    if (insertError) throw new Error(insertError.message);
    results.push({ ats: board.ats, slug: board.slug, region: board.region, action: "inserted", id: inserted.id });
  }

  console.log(JSON.stringify({ activated: results.filter((row) => row.action === "enabled" || row.action === "inserted").length, publish: false, results }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "historical activation failed");
  process.exit(1);
});
