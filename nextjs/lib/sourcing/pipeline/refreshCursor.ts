export type RefreshCursor = {
  pendingIds: string[];
  processedIds: string[];
  processedCount: number;
  listedCount: number;
  normalizeOffset: number;
  ingestDone: boolean;
};

function asStringIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || "").trim()).filter(Boolean);
}

export function parseRefreshCursor(summary: unknown): RefreshCursor | null {
  if (!summary || typeof summary !== "object") return null;
  const raw = (summary as { cursor?: unknown }).cursor;
  if (!raw || typeof raw !== "object") return null;
  const cursor = raw as Partial<RefreshCursor>;
  const processedIds = asStringIds(cursor.processedIds);
  const pendingIds = asStringIds(cursor.pendingIds);
  const processedCount = Number(cursor.processedCount);
  const listedCount = Number(cursor.listedCount);
  const normalizeOffset = Number(cursor.normalizeOffset);
  return {
    pendingIds,
    processedIds,
    processedCount: Number.isFinite(processedCount) ? processedCount : processedIds.length,
    listedCount: Number.isFinite(listedCount) ? listedCount : 0,
    normalizeOffset: Number.isFinite(normalizeOffset) ? normalizeOffset : 0,
    ingestDone: cursor.ingestDone === true,
  };
}

export function cursorFromSummary(summary: unknown): RefreshCursor | null {
  return parseRefreshCursor(summary);
}

/** Real progress means the cursor moved. A partial flag or a repeated list count is not enough. */
export function cursorAdvanced(previous: RefreshCursor | null, next: RefreshCursor | null): boolean {
  if (!next) return false;
  if (!previous) {
    return next.processedCount > 0 || next.normalizeOffset > 0 || (next.ingestDone && next.listedCount > 0);
  }
  if (next.processedCount > previous.processedCount) return true;
  if (next.normalizeOffset > previous.normalizeOffset) return true;
  if (next.pendingIds.length < previous.pendingIds.length) return true;
  if (next.ingestDone && !previous.ingestDone) return true;
  return false;
}

export function buildRefreshCursor(args: {
  listedCount: number;
  processedIds: readonly string[];
  pendingIds: readonly string[];
  normalizeOffset?: number;
  ingestDone?: boolean;
}): RefreshCursor {
  const processedIds = asStringIds(args.processedIds);
  const pendingIds = asStringIds(args.pendingIds);
  return {
    pendingIds,
    processedIds,
    processedCount: processedIds.length,
    listedCount: Math.max(0, args.listedCount),
    normalizeOffset: Math.max(0, Number(args.normalizeOffset) || 0),
    ingestDone: args.ingestDone === true,
  };
}

export function continuePendingIds(freshIds: readonly string[], cursor: RefreshCursor | null): string[] {
  const fresh = freshIds.map((id) => String(id || "").trim()).filter(Boolean);
  if (!cursor || cursor.processedIds.length === 0) return fresh;
  const done = new Set(cursor.processedIds);
  return fresh.filter((id) => !done.has(id));
}
