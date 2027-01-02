/** A refresh slice may write this many missing or disabled seed boards, then it fetches one due board. */
export const SEED_WRITES_PER_SLICE = 8;

/** Identifiers per bulk read. One read covers a chunk, not one round trip per board. */
export const SEED_LOOKUP_CHUNK = 100;

/** Leave this much of the slice budget for the board fetch after seed writes. */
export const SEED_WRITE_RESERVE_MS = 20_000;

export type SeedSliceBoard = {
  displayName: string;
  sourceType: string;
  atsIdentifier: string;
  baseUrl: string;
  website: string | null;
};

export type StoredSeedSource = {
  atsIdentifier: string | null;
  normalizedUrl: string | null;
  enabled: boolean;
  validationState: string;
  sourceType: string;
  companyId: string | null;
  confirmedDead?: boolean;
};

/** A 404 or missing board token is a confirmed dead ATS source. Seed must not turn it back on. */
export function sourceRunConfirmsDeadAts(status?: string | null, errorSummary?: string | null) {
  if ((status || "") !== "failed") return false;
  const message = errorSummary || "";
  return /\(404\)/.test(message) || /Missing .* board token/.test(message);
}

export function seedBoardUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

export function seedWriteAllowed(deadline: number | null | undefined, now = Date.now(), reserveMs = SEED_WRITE_RESERVE_MS) {
  if (typeof deadline !== "number") return true;
  return now + reserveMs < deadline;
}

function matchesBoard(board: SeedSliceBoard, row: StoredSeedSource) {
  if (row.atsIdentifier && row.atsIdentifier === board.atsIdentifier) return true;
  return Boolean(row.normalizedUrl) && row.normalizedUrl === seedBoardUrl(board.baseUrl);
}

/** A stored board is refreshable when the nightly queue is allowed to fetch it. */
export function seedBoardNeedsWrite(board: SeedSliceBoard, existing: readonly StoredSeedSource[]) {
  const match = existing.find((row) => matchesBoard(board, row));
  if (!match) return true;
  if (match.enabled !== true && match.confirmedDead) return false;
  return (
    match.enabled !== true ||
    match.validationState !== "allowed" ||
    match.sourceType !== board.sourceType ||
    match.atsIdentifier !== board.atsIdentifier ||
    !match.companyId
  );
}

/**
 * Boards that still need a database write, in seed-list order.
 * The first `limit` are this slice's work. `remaining` is everything after that,
 * so a later slice continues through the list instead of dropping the tail.
 */
export function selectSeedSliceWork<T extends SeedSliceBoard>(boards: readonly T[], existing: readonly StoredSeedSource[], limit: number) {
  const needs = boards.filter((board) => seedBoardNeedsWrite(board, existing));
  const cap = Math.max(0, Math.min(SEED_WRITES_PER_SLICE, limit));
  return {
    work: needs.slice(0, cap),
    remaining: Math.max(0, needs.length - cap),
  };
}
