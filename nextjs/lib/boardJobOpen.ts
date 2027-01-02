/** Existing Jobs board selection. The indexable address stays `/jobs/[slug]`. */
export const BOARD_JOB_PARAM = "jobId";
export const BOARD_JOB_EVENT = "cp-open-board-job";
export const BOARD_JOB_CLOSE_EVENT = "cp-close-board-job";

export function boardJobHref(jobId: string, search = ""): string {
  const id = jobId.trim();
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.delete("alert");
  if (id) params.set(BOARD_JOB_PARAM, id);
  else params.delete(BOARD_JOB_PARAM);
  const qs = params.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

export function boardJobIdFromSearch(search: string): string {
  return (new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get(BOARD_JOB_PARAM) || "").trim();
}

export function isJobsBoardPath(pathname: string | null | undefined): boolean {
  return (pathname || "") === "/jobs";
}

/** Open a role on the Jobs board. Already on `/jobs`: keep filters and do not reload. */
export function openBoardJob(jobId: string, input: { pathname: string; search: string; push: (href: string) => void }) {
  const id = jobId.trim();
  if (!id) return;
  if (isJobsBoardPath(input.pathname)) {
    const href = boardJobHref(id, input.search);
    const here = `${input.pathname}${input.search || ""}`;
    if (here !== href) {
      window.history.pushState({ cpJobInfo: true }, "", href);
    }
    window.dispatchEvent(new CustomEvent(BOARD_JOB_EVENT, { detail: { jobId: id } }));
    return;
  }
  input.push(boardJobHref(id));
}
