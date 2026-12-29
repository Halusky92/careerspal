import { boardKey } from "./identity";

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
