import type { SupabaseClient } from "@supabase/supabase-js";
import { seedCompanySlug } from "./seedBoards";

/**
 * The 11 enabled boards that currently have no company.
 * This list is the only set the narrow attach path may touch.
 * It is not called from the nightly pipeline or seed-ingest.
 */
export const IDENTIFIED_PROBLEM_BOARDS = [
  { key: "array", atsIdentifier: "array", displayName: "Array" },
  { key: "betterup", atsIdentifier: "betterup", displayName: "betterup" },
  { key: "chipping-concrete", atsIdentifier: "chipping-concrete", displayName: "chipping-concrete" },
  { key: "monday.com", atsIdentifier: "monday.com", displayName: "monday.com" },
  { key: "notion", atsIdentifier: "notion", displayName: null },
  { key: "outreach", atsIdentifier: "outreach", displayName: "Outreach" },
  { key: "pomelo-care", atsIdentifier: "pomelo-care", displayName: "pomelo-care" },
  { key: "stripe", atsIdentifier: "stripe", displayName: null },
  { key: "temporal", atsIdentifier: "temporal", displayName: "Temporal" },
  { key: "vesta", atsIdentifier: "vesta", displayName: "vesta" },
  { key: "webflow", atsIdentifier: null, displayName: "webflow" },
] as const;

export type IdentifiedProblemBoard = (typeof IDENTIFIED_PROBLEM_BOARDS)[number];

export type IdentifiedBoardSourceRow = {
  id: string;
  display_name: string | null;
  ats_identifier: string | null;
  company_id: string | null;
  enabled: boolean | null;
};

export type IdentifiedBoardCompanyRow = {
  id: string;
  name?: string | null;
  slug?: string | null;
};

export type IdentifiedBoardAttachPlan = {
  board: string;
  sourceId: string;
  displayName: string | null;
  atsIdentifier: string | null;
  currentCompanyId: string | null;
  enabled: boolean | null;
  attachCompanyId: string | null;
  attachCompanyName: string | null;
  attachCompanySlug: string | null;
  fieldsThatWouldChange: string[];
  wouldInsertCompany: boolean;
  wouldChangeEnabled: boolean;
  blockedReason: string | null;
};

const SOURCE_COLUMNS = "id,display_name,ats_identifier,company_id,enabled";
const COMPANY_COLUMNS = "id,name,slug";

function lookupNames(values: Array<string | null | undefined>) {
  const names: string[] = [];
  for (const value of values) {
    const name = String(value || "").trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function normalizeBoardToken(value: string | null | undefined) {
  return String(value || "").trim().toLowerCase();
}

function errorText(error: { message?: string } | null | undefined) {
  return error?.message?.trim() || "no row returned";
}

export function matchIdentifiedProblemBoard(row: Pick<IdentifiedBoardSourceRow, "display_name" | "ats_identifier">) {
  const identifier = normalizeBoardToken(row.ats_identifier);
  const displayName = normalizeBoardToken(row.display_name);
  return (
    IDENTIFIED_PROBLEM_BOARDS.find((board) => {
      if (board.atsIdentifier) return identifier === board.atsIdentifier;
      return !identifier && displayName === normalizeBoardToken(board.displayName);
    }) || null
  );
}

export function findCompanyInRows(
  companies: readonly IdentifiedBoardCompanyRow[],
  names: Array<string | null | undefined>,
) {
  const namesToTry = lookupNames(names);
  for (const name of namesToTry) {
    const named = companies.find((company) => company.name === name);
    if (named?.id) return named;
  }
  const seenSlugs = new Set<string>();
  for (const name of namesToTry) {
    const slug = seedCompanySlug(name);
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    const slugged = companies.find((company) => company.slug === slug);
    if (slugged?.id) return slugged;
  }
  return null;
}

/**
 * Dry-run planner for the 11 identified boards.
 * Never inserts a company, never renames, and never changes enabled.
 */
export function planIdentifiedBoardAttaches(
  sources: readonly IdentifiedBoardSourceRow[],
  companies: readonly IdentifiedBoardCompanyRow[],
): IdentifiedBoardAttachPlan[] {
  return IDENTIFIED_PROBLEM_BOARDS.map((board) => {
    const matches = sources.filter((row) => matchIdentifiedProblemBoard(row)?.key === board.key);
    if (matches.length !== 1) {
      return {
        board: board.key,
        sourceId: matches[0]?.id || "",
        displayName: matches[0]?.display_name ?? board.displayName,
        atsIdentifier: matches[0]?.ats_identifier ?? board.atsIdentifier,
        currentCompanyId: matches[0]?.company_id ?? null,
        enabled: matches[0]?.enabled ?? null,
        attachCompanyId: null,
        attachCompanyName: null,
        attachCompanySlug: null,
        fieldsThatWouldChange: [],
        wouldInsertCompany: false,
        wouldChangeEnabled: false,
        blockedReason: matches.length === 0 ? "source row missing" : "more than one source row matched",
      };
    }
    const row = matches[0];
    if (row.company_id) {
      const current = companies.find((company) => company.id === row.company_id);
      return {
        board: board.key,
        sourceId: row.id,
        displayName: row.display_name,
        atsIdentifier: row.ats_identifier,
        currentCompanyId: row.company_id,
        enabled: row.enabled,
        attachCompanyId: row.company_id,
        attachCompanyName: current?.name || null,
        attachCompanySlug: current?.slug || null,
        fieldsThatWouldChange: [],
        wouldInsertCompany: false,
        wouldChangeEnabled: false,
        blockedReason: null,
      };
    }
    const matched = findCompanyInRows(companies, [
      row.display_name,
      row.ats_identifier,
      board.displayName,
      board.atsIdentifier,
    ]);
    if (!matched?.id) {
      return {
        board: board.key,
        sourceId: row.id,
        displayName: row.display_name,
        atsIdentifier: row.ats_identifier,
        currentCompanyId: null,
        enabled: row.enabled,
        attachCompanyId: null,
        attachCompanyName: null,
        attachCompanySlug: null,
        fieldsThatWouldChange: [],
        wouldInsertCompany: true,
        wouldChangeEnabled: false,
        blockedReason: "no existing company match; insert is not allowed",
      };
    }
    return {
      board: board.key,
      sourceId: row.id,
      displayName: row.display_name,
      atsIdentifier: row.ats_identifier,
      currentCompanyId: null,
      enabled: row.enabled,
      attachCompanyId: matched.id,
      attachCompanyName: matched.name || null,
      attachCompanySlug: matched.slug || null,
      fieldsThatWouldChange: ["sourcing_sources.company_id"],
      wouldInsertCompany: false,
      wouldChangeEnabled: false,
      blockedReason: null,
    };
  });
}

export function identifiedBoardAttachBlocked(plans: readonly IdentifiedBoardAttachPlan[]) {
  return plans.filter((plan) => plan.blockedReason || plan.wouldInsertCompany || plan.wouldChangeEnabled);
}

async function loadIdentifiedSources(sb: SupabaseClient) {
  const identifiers = IDENTIFIED_PROBLEM_BOARDS.map((board) => board.atsIdentifier).filter(
    (value): value is string => Boolean(value),
  );
  const identified = await sb.from("sourcing_sources").select(SOURCE_COLUMNS).in("ats_identifier", identifiers);
  if (identified.error) {
    throw new Error(`Unable to read identified problem boards: ${errorText(identified.error)}`);
  }
  const webflow = await sb
    .from("sourcing_sources")
    .select(SOURCE_COLUMNS)
    .is("ats_identifier", null)
    .eq("display_name", "webflow");
  if (webflow.error) {
    throw new Error(`Unable to read the webflow board: ${errorText(webflow.error)}`);
  }
  return [...((identified.data || []) as IdentifiedBoardSourceRow[]), ...((webflow.data || []) as IdentifiedBoardSourceRow[])];
}

async function findExistingCompany(sb: SupabaseClient, names: Array<string | null | undefined>) {
  const namesToTry = lookupNames(names);
  for (const name of namesToTry) {
    const named = await sb.from("companies").select(COMPANY_COLUMNS).eq("name", name).maybeSingle();
    if (named.error) throw new Error(`Unable to read company ${name}: ${errorText(named.error)}`);
    if (named.data?.id) return named.data as IdentifiedBoardCompanyRow;
  }
  const seenSlugs = new Set<string>();
  for (const name of namesToTry) {
    const slug = seedCompanySlug(name);
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    const slugged = await sb.from("companies").select(COMPANY_COLUMNS).eq("slug", slug).maybeSingle();
    if (slugged.error) throw new Error(`Unable to read company slug ${slug}: ${errorText(slugged.error)}`);
    if (slugged.data?.id) return slugged.data as IdentifiedBoardCompanyRow;
  }
  return null;
}

async function loadCompaniesForSources(sb: SupabaseClient, sources: readonly IdentifiedBoardSourceRow[]) {
  const companies: IdentifiedBoardCompanyRow[] = [];
  const seen = new Set<string>();
  for (const board of IDENTIFIED_PROBLEM_BOARDS) {
    const row = sources.find((source) => matchIdentifiedProblemBoard(source)?.key === board.key);
    if (!row) continue;
    if (row.company_id) {
      const current = await sb.from("companies").select(COMPANY_COLUMNS).eq("id", row.company_id).maybeSingle();
      if (current.error) throw new Error(`Unable to read company ${row.company_id}: ${errorText(current.error)}`);
      if (current.data?.id && !seen.has(current.data.id)) {
        seen.add(current.data.id);
        companies.push(current.data as IdentifiedBoardCompanyRow);
      }
      continue;
    }
    const matched = await findExistingCompany(sb, [
      row.display_name,
      row.ats_identifier,
      board.displayName,
      board.atsIdentifier,
    ]);
    if (matched?.id && !seen.has(matched.id)) {
      seen.add(matched.id);
      companies.push(matched);
    }
  }
  return companies;
}

/**
 * Attach existing companies to the 11 identified boards only.
 * Default is dry-run. A write updates sourcing_sources.company_id only.
 * Throws if a board would insert a company or change enabled state.
 */
export async function attachIdentifiedProblemBoards(
  sb: SupabaseClient,
  args?: { dryRun?: boolean },
) {
  const sources = await loadIdentifiedSources(sb);
  const companies = await loadCompaniesForSources(sb, sources);
  const plans = planIdentifiedBoardAttaches(sources, companies);
  const blocked = identifiedBoardAttachBlocked(plans);
  if (blocked.length > 0) {
    throw new Error(
      `Identified board attach stopped: ${blocked.map((plan) => `${plan.board}: ${plan.blockedReason || "unsafe change"}`).join("; ")}`,
    );
  }
  if (args?.dryRun !== false) {
    return { dryRun: true, attached: 0, plans };
  }
  let attached = 0;
  for (const plan of plans) {
    if (!plan.attachCompanyId || plan.currentCompanyId || plan.fieldsThatWouldChange.length === 0) continue;
    const updated = await sb
      .from("sourcing_sources")
      .update({ company_id: plan.attachCompanyId })
      .eq("id", plan.sourceId)
      .is("company_id", null);
    if (updated.error) {
      throw new Error(`Unable to attach ${plan.board} company: ${errorText(updated.error)}`);
    }
    attached += 1;
  }
  return { dryRun: false, attached, plans };
}
