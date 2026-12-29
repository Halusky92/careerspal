import { boardKey } from "./identity";

export type HistoricalSnapshot = {
  key: string;
  ats: string;
  slug: string;
  region: string;
  job_id: string;
};

export function mergeSnapshots<T extends HistoricalSnapshot>(
  previous: T[],
  today: T[],
  scannedBoards: Array<{ ats: string; slug: string; region: string }>,
) {
  const scanned = new Set(scannedBoards.map((board) => boardKey(board)));
  const kept = previous.filter((row) => !scanned.has(boardKey(row)));
  return [...kept, ...today];
}

export function temporaryBoardError(error?: string | null) {
  const value = (error || "").trim();
  return Boolean(value) && value !== "http_404";
}
