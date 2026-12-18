import type { Job } from "../types";
import type { BoardIndexMode } from "./boardFilterIndex";

export type BoardIndexPayload = {
  index: Job[];
  indexMode: BoardIndexMode;
};

let parsed: BoardIndexPayload | null = null;
let pending: Promise<BoardIndexPayload | null> | null = null;

export function peekBoardIndex(): BoardIndexPayload | null {
  return parsed;
}

/** Start (or reuse) the catalog fetch. The jobs page paints without waiting on this. */
export function loadBoardIndex(): Promise<BoardIndexPayload | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (parsed) return Promise.resolve(parsed);
  if (pending) return pending;
  pending = fetch("/api/board-index")
    .then(async (response) => {
      if (!response.ok) return null;
      const data = (await response.json()) as { index?: Job[]; indexMode?: string };
      if (!Array.isArray(data.index)) return null;
      parsed = {
        index: data.index,
        indexMode: data.indexMode === "filter" ? "filter" : "card",
      };
      return parsed;
    })
    .catch(() => null);
  return pending;
}
