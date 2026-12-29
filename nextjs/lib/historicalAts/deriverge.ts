import { HISTORICAL_ATS, boardKey } from "./identity";
import { parseDerivergeDirectory, type DerivergeDirectory } from "./registry";

export const DERIVERGE_DIRECTORY = "https://deriverge.com/tools/data/ats/";

export type DerivergeBoard = {
  ats: string;
  slug: string;
  region: string;
  company?: string | null;
  open_jobs?: number;
};

export function bratislavaWeekday(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bratislava", weekday: "short" }).format(now);
}

export function shouldRefreshDeriverge(now = new Date(), force = false) {
  return force || bratislavaWeekday(now) === "Sun";
}

export function derivergeBoardsFromDirectory(ats: string, payload: DerivergeDirectory): DerivergeBoard[] {
  const boards = parseDerivergeDirectory(ats, payload);
  if (!Array.isArray(payload.columns) || !Array.isArray(payload.rows)) return boards;
  const columns = payload.columns.map((column) => String(column));
  const jobsBySlug = new Map<string, number>();
  for (const raw of payload.rows) {
    if (!Array.isArray(raw)) continue;
    const record: Record<string, unknown> = {};
    columns.forEach((name, index) => {
      record[name] = raw[index];
    });
    const jobs = Number(record.openJobs);
    jobsBySlug.set(String(record.key || "").trim().toLowerCase(), Number.isFinite(jobs) ? jobs : 0);
  }
  return boards.map((board) => {
    const rawKey = board.ats === "lever" && board.region === "eu" ? `eu:${board.slug}` : board.slug;
    return {
      ...board,
      open_jobs: jobsBySlug.get(rawKey.toLowerCase()) || jobsBySlug.get(board.slug.toLowerCase()) || 0,
    };
  });
}

export async function loadLiveDeriverge(
  fetchJson: (url: string) => Promise<unknown> = defaultFetchJson,
): Promise<{ boards: DerivergeBoard[]; errors: Array<{ source: string; error: string }> }> {
  const boards: DerivergeBoard[] = [];
  const errors: Array<{ source: string; error: string }> = [];
  for (const ats of HISTORICAL_ATS) {
    const source = `${DERIVERGE_DIRECTORY}${ats}.json`;
    try {
      const payload = (await fetchJson(source)) as DerivergeDirectory;
      boards.push(...derivergeBoardsFromDirectory(ats, payload));
    } catch (error) {
      errors.push({ source, error: error instanceof Error ? error.message : "deriverge fetch failed" });
    }
  }
  return { boards, errors };
}

async function defaultFetchJson(url: string) {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`http_${response.status}`);
  return response.json();
}

export function refreshDeriverge(args: {
  current: DerivergeBoard[];
  previous: DerivergeBoard[];
  registryKeys: Set<string>;
}) {
  const previousByKey = new Map(args.previous.map((board) => [boardKey(board), board]));
  const currentKeys = new Set(args.current.map((board) => boardKey(board)));
  const added = args.current.filter((board) => !previousByKey.has(boardKey(board)));
  const removed = args.previous.filter((board) => !currentKeys.has(boardKey(board)));
  const changed = args.current.filter((board) => {
    const before = previousByKey.get(boardKey(board));
    return Boolean(before) && Number(before?.open_jobs || 0) !== Number(board.open_jobs || 0);
  });
  return {
    boards: args.current.length,
    added: added.map((board) => boardKey(board)),
    removed: removed.map((board) => boardKey(board)),
    changed: changed.map((board) => ({
      key: boardKey(board),
      before: previousByKey.get(boardKey(board))?.open_jobs || 0,
      after: board.open_jobs || 0,
    })),
    missing_from_registry: args.current.filter((board) => !args.registryKeys.has(boardKey(board))).map((board) => boardKey(board)),
    report_only: true,
    enabled_added: 0,
  };
}
