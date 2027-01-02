import type { supabaseAdmin } from "../supabaseAdmin";
import {
  enabledCaseDuplicateTwin,
  lastingActivationDecision,
  lastingActivationWrite,
  manualActivationDecision,
  type LastingActivationDecision,
  type SourceIdentityRow,
} from "./activation";

type AdminClient = NonNullable<typeof supabaseAdmin>;

type SourceRow = SourceIdentityRow & {
  validation_state?: string | null;
  approval_decision?: string | null;
  approval_notes?: string | null;
};

async function sourcesForAts(sb: AdminClient, ats: string) {
  const { data, error } = await sb
    .from("sourcing_sources")
    .select("id,enabled,ats_identifier,validation_state,approval_decision,approval_notes")
    .eq("source_type", ats);
  if (error) throw new Error(error.message);
  return (data || []) as SourceRow[];
}

async function latestRun(sb: AdminClient, sourceId: string) {
  const { data, error } = await sb
    .from("sourcing_source_runs")
    .select("status,error_summary")
    .eq("source_id", sourceId)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data || null) as { status?: string | null; error_summary?: string | null } | null;
}

async function writeActivation(sb: AdminClient, sourceId: string) {
  const { error } = await sb.from("sourcing_sources").update(lastingActivationWrite()).eq("id", sourceId);
  if (error) throw new Error(error.message);
}

export async function activateBoardAfterSuccessfulHandoff(
  sb: AdminClient,
  args: {
    activateEnabled: boolean;
    dryRun?: boolean;
    sourceId: string;
    ats: string;
    slug: string;
    publishedCount: number;
    wasEnabledBeforeHandoff: boolean;
    existedBeforeHandoff: boolean;
    originalEnabled?: boolean | null;
    originalNotes?: string | null;
    originalValidationState?: string | null;
    originalApprovalDecision?: string | null;
    deferredCount?: number;
    rejectedCount?: number;
    unqualified?: boolean;
    partialRun?: boolean;
  },
): Promise<LastingActivationDecision & { id: string; wrote: boolean }> {
  const rows = await sourcesForAts(sb, args.ats);
  const run = await latestRun(sb, args.sourceId);
  const decision = lastingActivationDecision({
    ...args,
    latestRunStatus: run?.status,
    latestRunError: run?.error_summary,
    enabledCaseTwin: enabledCaseDuplicateTwin(rows, { sourceId: args.sourceId, slug: args.slug }),
  });
  if (!decision.activate) return { ...decision, id: args.sourceId, wrote: false };
  await writeActivation(sb, args.sourceId);
  return { ...decision, id: args.sourceId, wrote: true };
}

export async function activateApprovedBoard(
  sb: AdminClient,
  args: {
    activateEnabled: boolean;
    sourceId: string;
    ats: string;
    slug: string;
  },
): Promise<LastingActivationDecision & { id: string; wrote: boolean }> {
  const rows = await sourcesForAts(sb, args.ats);
  const current = rows.find((row) => row.id === args.sourceId) || null;
  const run = await latestRun(sb, args.sourceId);
  const decision = manualActivationDecision({
    activateEnabled: args.activateEnabled,
    existed: Boolean(current),
    enabled: current?.enabled,
    notes: current?.approval_notes,
    validationState: current?.validation_state,
    approvalDecision: current?.approval_decision,
    latestRunStatus: run?.status,
    latestRunError: run?.error_summary,
    enabledCaseTwin: enabledCaseDuplicateTwin(rows, { sourceId: args.sourceId, slug: args.slug }),
  });
  if (!decision.activate) return { ...decision, id: args.sourceId, wrote: false };
  await writeActivation(sb, args.sourceId);
  return { ...decision, id: args.sourceId, wrote: true };
}
