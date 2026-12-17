import { createJobSlug } from "./jobs";
import { URL_FILTER_KEYS } from "./boardListQuery";

export type BoardQuery = Record<string, string | string[] | undefined>;

export function firstQueryValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value.find((item) => item && item.trim()) || "").trim();
  return (value || "").trim();
}

function hasBoardFilter(search: BoardQuery): boolean {
  return URL_FILTER_KEYS.some((key) => firstQueryValue(search[key]).length > 0);
}

export type BoardIndexDecision = {
  canonical: string;
  /** False when this exact URL must not be the page Google indexes. */
  index: boolean;
};

/**
 * The board HTML is the full list. A filter query does not change that HTML,
 * so Google must not index `/jobs?location=` or `/jobs?tools=` as their own pages.
 * `/jobs?jobId=` opens the side panel for people. The indexable address is the role URL.
 */
export function boardQueryIndexing(input: {
  search: BoardQuery;
  job?: { id: string; title?: string | null } | null;
  siteUrl: string;
}): BoardIndexDecision {
  const siteUrl = input.siteUrl.replace(/\/+$/, "");
  const boardUrl = `${siteUrl}/jobs`;
  const jobId = firstQueryValue(input.search.jobId);
  if (jobId) {
    if (!input.job?.id) return { canonical: boardUrl, index: false };
    const slug = createJobSlug({ id: input.job.id, title: input.job.title || "role" });
    return { canonical: `${siteUrl}/jobs/${slug}`, index: false };
  }
  if (hasBoardFilter(input.search)) return { canonical: boardUrl, index: false };
  return { canonical: boardUrl, index: true };
}
