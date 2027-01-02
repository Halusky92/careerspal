import { boardKey, normalizeAts, normalizeRegion } from "./identity";

export type ActivationBoard = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
};

export function parseActivationList(raw: unknown): ActivationBoard[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: ActivationBoard[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const ats = normalizeAts(String(record.ats || record.provider || ""));
    const slug = String(record.slug || "").trim();
    const regionRaw = String(record.region || "").trim();
    if (!ats || !slug || !regionRaw) continue;
    const board = {
      ats,
      slug,
      region: normalizeRegion(regionRaw),
      company: typeof record.company === "string" ? record.company : null,
    };
    const key = boardKey(board);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(board);
  }
  return out;
}

export const TEMPORARY_HANDOFF_NOTE = "historical monitoring handoff temporary";
export const RESTORED_HANDOFF_NOTE = "historical monitoring handoff restored";
export const LASTING_ACTIVATION_NOTE = "historical monitoring lasting activation";
export const AUTO_HANDOFF_NOTE = "historical monitoring auto handoff";
export const MANUAL_HANDOFF_NOTE = "historical monitoring handoff";

const HISTORICAL_HANDOFF_NOTES = new Set([
  TEMPORARY_HANDOFF_NOTE,
  RESTORED_HANDOFF_NOTE,
  LASTING_ACTIVATION_NOTE,
  AUTO_HANDOFF_NOTE,
  MANUAL_HANDOFF_NOTE,
]);

export type LastingActivationReason =
  | "activate"
  | "already_enabled"
  | "switch_off"
  | "scan"
  | "dry_run"
  | "no_published_role"
  | "rejected"
  | "deferred"
  | "unqualified"
  | "manually_deactivated"
  | "broken"
  | "case_duplicate"
  | "not_allowed"
  | "approval_rejected"
  | "partial";

export type LastingActivationDecision = {
  activate: boolean;
  keepEnabled: boolean;
  reason: LastingActivationReason;
};

export type LastingActivationInput = {
  activateEnabled: boolean;
  dryRun?: boolean;
  duringScan?: boolean;
  publishedCount: number;
  wasEnabledBeforeHandoff: boolean;
  existedBeforeHandoff: boolean;
  originalEnabled?: boolean | null;
  originalNotes?: string | null;
  originalValidationState?: string | null;
  originalApprovalDecision?: string | null;
  latestRunStatus?: string | null;
  latestRunError?: string | null;
  enabledCaseTwin?: boolean;
  deferredCount?: number;
  rejectedCount?: number;
  unqualified?: boolean;
  partialRun?: boolean;
};

export type SourceIdentityRow = {
  id: string;
  enabled?: boolean | null;
  ats_identifier?: string | null;
};

export function isHistoricalHandoffNote(notes?: string | null) {
  return HISTORICAL_HANDOFF_NOTES.has((notes || "").trim());
}

/** A 404 or missing board token is a confirmed dead ATS source. */
export function sourceRunConfirmsBrokenAts(status?: string | null, errorSummary?: string | null) {
  if ((status || "") !== "failed") return false;
  const message = errorSummary || "";
  return /\(404\)/.test(message) || /Missing .* board token/.test(message);
}

export function sameAtsIdentifier(left?: string | null, right?: string | null) {
  return (left || "").trim().toLowerCase() === (right || "").trim().toLowerCase() && Boolean((left || "").trim());
}

export function enabledCaseDuplicateTwin(
  rows: SourceIdentityRow[],
  args: { sourceId: string; slug: string },
) {
  return rows.some(
    (row) => row.id !== args.sourceId && row.enabled === true && sameAtsIdentifier(row.ats_identifier, args.slug),
  );
}

export function lastingActivationWrite(now = new Date()) {
  return {
    enabled: true,
    validation_state: "allowed" as const,
    approval_decision: "approved_as_official_ats" as const,
    approved_at: now.toISOString(),
    approval_notes: LASTING_ACTIVATION_NOTE,
  };
}

function skip(reason: LastingActivationReason, keepEnabled = false): LastingActivationDecision {
  return { activate: false, keepEnabled, reason };
}

/**
 * Lasting activation runs only after a successful historical handoff that published
 * at least one role. Scan, dry-run, and a disabled HISTORICAL_ATS_ACTIVATE switch stay off.
 */
export function lastingActivationDecision(input: LastingActivationInput): LastingActivationDecision {
  if (input.duringScan) return skip("scan");
  if (input.dryRun) return skip("dry_run");
  if (!input.activateEnabled) return skip("switch_off", input.wasEnabledBeforeHandoff);
  if (input.partialRun) return skip("partial", input.wasEnabledBeforeHandoff);
  if (input.publishedCount < 1) {
    if ((input.deferredCount || 0) > 0 && (input.rejectedCount || 0) === 0) return skip("deferred", input.wasEnabledBeforeHandoff);
    if ((input.rejectedCount || 0) > 0) return skip("rejected", input.wasEnabledBeforeHandoff);
    if (input.unqualified) return skip("unqualified", input.wasEnabledBeforeHandoff);
    return skip("no_published_role", input.wasEnabledBeforeHandoff);
  }
  if (input.wasEnabledBeforeHandoff) return skip("already_enabled", true);
  if (input.enabledCaseTwin) return skip("case_duplicate");
  if (input.existedBeforeHandoff && input.originalValidationState && input.originalValidationState !== "allowed") {
    return skip("not_allowed");
  }
  const approval = (input.originalApprovalDecision || "").trim();
  if (approval === "rejected_third_party" || approval === "held") return skip("approval_rejected");
  if (sourceRunConfirmsBrokenAts(input.latestRunStatus, input.latestRunError)) return skip("broken");
  if (
    input.existedBeforeHandoff &&
    input.originalEnabled !== true &&
    !isHistoricalHandoffNote(input.originalNotes)
  ) {
    return skip("manually_deactivated");
  }
  return { activate: true, keepEnabled: true, reason: "activate" };
}

/** Manual approved-list activation still does not publish. It keeps the same board protections. */
export function manualActivationDecision(input: {
  activateEnabled: boolean;
  existed: boolean;
  enabled?: boolean | null;
  notes?: string | null;
  validationState?: string | null;
  approvalDecision?: string | null;
  latestRunStatus?: string | null;
  latestRunError?: string | null;
  enabledCaseTwin?: boolean;
}): LastingActivationDecision {
  if (!input.activateEnabled) return skip("switch_off", input.enabled === true);
  if (input.enabledCaseTwin) return skip("case_duplicate", input.enabled === true);
  if (input.existed && input.validationState && input.validationState !== "allowed") return skip("not_allowed");
  const approval = (input.approvalDecision || "").trim();
  if (approval === "rejected_third_party" || approval === "held") return skip("approval_rejected");
  if (sourceRunConfirmsBrokenAts(input.latestRunStatus, input.latestRunError)) return skip("broken");
  if (input.existed && input.enabled !== true && !isHistoricalHandoffNote(input.notes)) {
    return skip("manually_deactivated");
  }
  if (input.enabled === true) return skip("already_enabled", true);
  return { activate: true, keepEnabled: true, reason: "activate" };
}
