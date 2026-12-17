import type { Job } from "../../types";

export type CompassBoard = { jobs: Job[]; failed: boolean };

let board: CompassBoard | null = null;
let pending: Promise<CompassBoard> | null = null;

export function peekCompassBoard(): CompassBoard | null {
  return board;
}

/** Keep the embedded matches board for later steps so they do not download the catalog again. */
export function seedCompassBoard(jobs: Job[]) {
  if (board || jobs.length === 0) return;
  board = { jobs, failed: false };
}

/** One public-board read for the whole Compass visit. Later steps filter it on the device. */
export function loadCompassBoard(): Promise<CompassBoard> {
  if (board) return Promise.resolve(board);
  if (!pending) {
    pending = fetch("/api/compass?view=catalog")
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        const data = (await response.json()) as { jobs?: Job[] };
        board = { jobs: Array.isArray(data.jobs) ? data.jobs : [], failed: false };
        return board;
      })
      .catch(() => {
        pending = null;
        return { jobs: [], failed: true } satisfies CompassBoard;
      });
  }
  return pending;
}
