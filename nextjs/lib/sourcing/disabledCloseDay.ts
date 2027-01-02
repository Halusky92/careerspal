import type { SupabaseClient } from "@supabase/supabase-js";
import { closeDisabledSourcePublishedJobs, type CloseDisabledOptions } from "./pipeline/closeMissingJobs";
import { sourcingDayKey } from "./pipeline/slice";

export const DISABLED_CLOSE_DAY_ACTION = "sourcing_disabled_close_day";
export const DISABLED_CLOSE_RUNNING_STALE_MS = 90 * 1000;

export type DisabledCloseStatus = "running" | "done" | "failed" | "partial";

export type DisabledCloseMark = {
  status?: string | null;
  createdAt?: string | null;
  processedSourceIds?: readonly string[] | null;
  closed?: number | null;
};

export type DisabledCloseDayResult = {
  action: "run" | "skip";
  reason: "already_ran_today" | "in_progress" | "completed" | "partial" | "failed";
  done: boolean;
  closed: number;
  processed: number;
  remaining: number;
  deferred: number;
};

/** A finished Bratislava day is skipped. A fresh running mark is left alone. Failed or stale work resumes. */
export function disabledCloseClaimDecision(
  existing: DisabledCloseMark | null,
  now: Date,
  staleMs = DISABLED_CLOSE_RUNNING_STALE_MS,
): "run" | "skip" {
  if (!existing) return "run";
  if (existing.status === "done") return "skip";
  if (existing.status !== "running") return "run";
  const age = now.getTime() - Date.parse(existing.createdAt || "");
  if (!Number.isFinite(age) || age >= staleMs) return "run";
  return "skip";
}

type DisabledCloseRow = {
  id: string;
  created_at: string;
  metadata?: {
    status?: string;
    day?: string;
    processedSourceIds?: string[];
    closed?: number;
  } | null;
};

function newer(left: DisabledCloseRow, right: DisabledCloseRow) {
  if (left.created_at !== right.created_at) return left.created_at > right.created_at;
  return left.id > right.id;
}

function processedIds(row: DisabledCloseRow | null) {
  return Array.isArray(row?.metadata?.processedSourceIds)
    ? row!.metadata!.processedSourceIds!.map((id) => String(id)).filter(Boolean)
    : [];
}

async function latestDisabledClose(sb: SupabaseClient, day: string): Promise<DisabledCloseRow | null> {
  const found = await sb
    .from("audit_logs")
    .select("id, created_at, metadata")
    .eq("action", DISABLED_CLOSE_DAY_ACTION)
    .contains("metadata", { day })
    .order("created_at", { ascending: false })
    .limit(5);
  if (found.error) throw new Error(found.error.message || "Unable to read the disabled-close day.");
  const rows = (found.data || []) as DisabledCloseRow[];
  return rows.sort((a, b) => (newer(a, b) ? -1 : 1))[0] || null;
}

async function writeDisabledCloseMetadata(
  sb: SupabaseClient,
  id: string,
  patch: Record<string, unknown>,
) {
  const current = await sb.from("audit_logs").select("metadata").eq("id", id).maybeSingle();
  if (current.error) throw new Error(current.error.message || "Unable to update disabled close.");
  const metadata = { ...((current.data?.metadata as Record<string, unknown> | null) || {}), ...patch };
  const updated = await sb.from("audit_logs").update({ metadata }).eq("id", id);
  if (updated.error) throw new Error(updated.error.message || "Unable to update disabled close.");
}

/** One disabled-board close per Bratislava day. A second start, even if it inserts first, does not repeat it. */
export async function claimDailyDisabledClose(
  sb: SupabaseClient,
  now = new Date(),
): Promise<
  | { action: "run"; id: string; processedSourceIds: string[]; closed: number }
  | { action: "skip"; reason: "already_ran_today" | "in_progress"; processedSourceIds: string[]; closed: number }
> {
  const day = sourcingDayKey(now);
  const existing = await latestDisabledClose(sb, day);
  const decision = disabledCloseClaimDecision(
    existing ? { status: existing.metadata?.status, createdAt: existing.created_at } : null,
    now,
  );
  if (decision === "skip") {
    return {
      action: "skip",
      reason: existing?.metadata?.status === "done" ? "already_ran_today" : "in_progress",
      processedSourceIds: processedIds(existing),
      closed: Number(existing?.metadata?.closed) || 0,
    };
  }
  const carried = processedIds(existing);
  const closed = Number(existing?.metadata?.closed) || 0;
  const inserted = await sb
    .from("audit_logs")
    .insert({
      actor_id: null,
      action: DISABLED_CLOSE_DAY_ACTION,
      metadata: { day, status: "running", processedSourceIds: carried, closed },
    })
    .select("id, created_at")
    .single();
  if (inserted.error || !inserted.data?.id) throw new Error(inserted.error?.message || "Unable to claim disabled close.");
  const winner = await latestDisabledClose(sb, day);
  if (!winner || winner.id !== inserted.data.id) {
    try {
      await writeDisabledCloseMetadata(sb, inserted.data.id, { status: "failed" });
    } catch {
      /* The newer claim owns the day. */
    }
    return { action: "skip", reason: "in_progress", processedSourceIds: carried, closed };
  }
  return { action: "run", id: inserted.data.id, processedSourceIds: carried, closed };
}

export async function finishDailyDisabledClose(
  sb: SupabaseClient,
  id: string,
  status: Exclude<DisabledCloseStatus, "running">,
  progress: { processedSourceIds: string[]; closed: number },
) {
  await writeDisabledCloseMetadata(sb, id, {
    status,
    processedSourceIds: progress.processedSourceIds,
    closed: progress.closed,
  });
}

/** Close published leftovers on disabled boards once a day, and resume the unfinished boards after a failure. */
export async function runDailyDisabledSourceClose(
  sb: SupabaseClient,
  args?: {
    now?: Date;
    deadline?: number | null;
    close?: typeof closeDisabledSourcePublishedJobs;
    closeOptions?: CloseDisabledOptions;
  },
): Promise<DisabledCloseDayResult> {
  const now = args?.now || new Date();
  const claim = await claimDailyDisabledClose(sb, now);
  if (claim.action === "skip") {
    return {
      action: "skip",
      reason: claim.reason,
      done: claim.reason === "already_ran_today",
      closed: claim.closed,
      processed: claim.processedSourceIds.length,
      remaining: 0,
      deferred: 0,
    };
  }

  const processed = new Set(claim.processedSourceIds);
  let closed = claim.closed;
  const close = args?.close || closeDisabledSourcePublishedJobs;
  try {
    const result = await close(sb, {
      ...args?.closeOptions,
      skipSourceIds: [...processed],
      deadline: args?.deadline,
      onSourceDone: async (sourceId, sourceClosed) => {
        processed.add(sourceId);
        closed += sourceClosed;
        await writeDisabledCloseMetadata(sb, claim.id, {
          status: "running",
          processedSourceIds: [...processed],
          closed,
        });
        if (args?.closeOptions?.onSourceDone) await args.closeOptions.onSourceDone(sourceId, sourceClosed);
      },
    });
    for (const sourceId of result.processedSourceIds) processed.add(sourceId);
    closed = claim.closed + result.closed;
    const remaining = result.remainingSourceIds.length + result.deferredSourceIds.length;
    const done = remaining === 0 && !result.stopped;
    await finishDailyDisabledClose(sb, claim.id, done ? "done" : "partial", {
      processedSourceIds: [...processed],
      closed,
    });
    return {
      action: "run",
      reason: done ? "completed" : "partial",
      done,
      closed,
      processed: processed.size,
      remaining: result.remainingSourceIds.length,
      deferred: result.deferredSourceIds.length,
    };
  } catch (error) {
    try {
      await finishDailyDisabledClose(sb, claim.id, "failed", {
        processedSourceIds: [...processed],
        closed,
      });
    } catch {
      /* The next start can reclaim a stale running mark. */
    }
    throw error;
  }
}
