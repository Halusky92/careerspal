import { HISTORICAL_ATS, boardKey, normalizeAts, normalizeRegion, type HistoricalAts } from "./identity";
import type { HistoricalBoard } from "./evaluate";

export type RegistryAddition = HistoricalBoard & {
  source: "deriverge" | "tavily";
  added_at: string;
};

export type PriorityBoard = HistoricalBoard & {
  source: "deriverge" | "tavily";
  queued_at: string;
};

export type DiscoveryBoardRow = {
  provider?: string | null;
  identifier?: string | null;
  company_name?: string | null;
  found_url?: string | null;
  api_url?: string | null;
};

export type DerivergeDirectory = {
  updated?: unknown;
  columns?: unknown;
  rows?: unknown;
};

const CORE = new Set<string>(HISTORICAL_ATS);

export function isSupportedAts(ats?: string | null): ats is HistoricalAts {
  return CORE.has(normalizeAts(ats));
}

export function regionFromBoardUrls(ats: string, foundUrl?: string | null, apiUrl?: string | null) {
  const blob = `${foundUrl || ""} ${apiUrl || ""}`.toLowerCase();
  if (ats === "lever" && (blob.includes("api.eu.lever.co") || blob.includes("jobs.eu.lever.co"))) return "eu";
  if (ats === "greenhouse" && blob.includes(".eu.greenhouse.io")) return "eu";
  return "default";
}

export function parseDerivergeSlug(ats: string, rawSlug: string) {
  let slug = rawSlug.trim();
  let region = "default";
  if (ats === "lever" && slug.toLowerCase().startsWith("eu:")) {
    slug = slug.slice(3);
    region = "eu";
  }
  return { slug: slug.trim(), region };
}

export function normalizeIncomingBoard(input: {
  ats?: string | null;
  slug?: string | null;
  region?: string | null;
  company?: string | null;
}): HistoricalBoard | null {
  const ats = normalizeAts(input.ats);
  if (!isSupportedAts(ats)) return null;
  const parsed = parseDerivergeSlug(ats, input.slug || "");
  const slug = parsed.slug;
  if (!slug) return null;
  const region = normalizeRegion(input.region || parsed.region);
  return {
    ats,
    slug,
    region,
    company: (input.company || "").trim() || slug,
  };
}

export function parseDerivergeDirectory(ats: string, payload: DerivergeDirectory): HistoricalBoard[] {
  const provider = normalizeAts(ats);
  if (!isSupportedAts(provider)) return [];
  if (!Array.isArray(payload.columns) || !Array.isArray(payload.rows)) return [];
  const columns = payload.columns.map((column) => String(column));
  const boards: HistoricalBoard[] = [];
  for (const raw of payload.rows) {
    if (!Array.isArray(raw)) continue;
    const record: Record<string, unknown> = {};
    columns.forEach((name, index) => {
      record[name] = raw[index];
    });
    const board = normalizeIncomingBoard({
      ats: provider,
      slug: String(record.key || ""),
      company: String(record.company || ""),
    });
    if (board) boards.push(board);
  }
  return boards;
}

export function boardsFromDiscoveryRows(rows: DiscoveryBoardRow[]): HistoricalBoard[] {
  const boards: HistoricalBoard[] = [];
  for (const row of rows) {
    const ats = normalizeAts(row.provider);
    const board = normalizeIncomingBoard({
      ats,
      slug: row.identifier,
      region: regionFromBoardUrls(ats, row.found_url, row.api_url),
      company: row.company_name,
    });
    if (board) boards.push(board);
  }
  return boards;
}

export function mergeRegistry(base: HistoricalBoard[], additions: HistoricalBoard[]) {
  const byKey = new Map<string, HistoricalBoard>();
  for (const board of [...base, ...additions]) {
    const normalized = normalizeIncomingBoard(board);
    if (!normalized) continue;
    const key = boardKey(normalized);
    if (!key || byKey.has(key)) continue;
    byKey.set(key, { ...normalized, company: board.company || normalized.company });
  }
  return [...byKey.values()];
}

export function growRegistry(args: {
  registry: HistoricalBoard[];
  incoming: Array<HistoricalBoard & { source: "deriverge" | "tavily" }>;
  now?: string;
}) {
  const known = new Set(args.registry.map((board) => boardKey(board)));
  const added: RegistryAddition[] = [];
  const addedAt = args.now || new Date().toISOString();
  for (const raw of args.incoming) {
    const board = normalizeIncomingBoard(raw);
    if (!board) continue;
    const key = boardKey(board);
    if (!key || known.has(key)) continue;
    known.add(key);
    added.push({
      ...board,
      company: raw.company || board.company,
      source: raw.source,
      added_at: addedAt,
    });
  }
  return {
    added,
    registry: mergeRegistry(args.registry, added),
  };
}

export function enqueuePriority(args: {
  previous: PriorityBoard[];
  added: RegistryAddition[];
  registry: HistoricalBoard[];
}) {
  const registryKeys = new Set(args.registry.map((board) => boardKey(board)));
  const byKey = new Map<string, PriorityBoard>();
  for (const board of args.previous) {
    const key = boardKey(board);
    if (!key || !registryKeys.has(key) || byKey.has(key)) continue;
    byKey.set(key, board);
  }
  for (const board of args.added) {
    const key = boardKey(board);
    if (!key || byKey.has(key)) continue;
    byKey.set(key, {
      ats: board.ats,
      slug: board.slug,
      region: board.region,
      company: board.company,
      source: board.source,
      queued_at: board.added_at,
    });
  }
  return [...byKey.values()];
}

export function remainingPriority(queue: PriorityBoard[], scannedOk: Array<{ ats: string; slug: string; region: string; error?: string | null }>) {
  const done = new Set(
    scannedOk.filter((row) => !row.error || row.error === "http_404").map((row) => boardKey(row)),
  );
  return queue.filter((board) => !done.has(boardKey(board)));
}

export function boardsForScan(args: {
  registry: HistoricalBoard[];
  slice: HistoricalBoard[];
  priority: PriorityBoard[];
  retries: HistoricalBoard[];
}) {
  const byKey = new Map(args.registry.map((board) => [boardKey(board), board]));
  const ordered: HistoricalBoard[] = [];
  const seen = new Set<string>();
  for (const group of [args.priority, args.slice, args.retries]) {
    for (const item of group) {
      const key = boardKey(item);
      const board = byKey.get(key);
      if (!board || seen.has(key)) continue;
      seen.add(key);
      ordered.push(board);
    }
  }
  return ordered;
}
