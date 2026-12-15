import { CATEGORY_HUBS, resolveCategoryHub } from "./categories";
import type { Job } from "../types";

export type HomeSearchSuggestion = {
  kind: "title" | "company" | "category";
  label: string;
  categorySlug?: string;
};

type SearchJob = Pick<Job, "title" | "company" | "category">;

/** Titles, companies, and categories from the roles already on the page. */
export function homeSearchSuggestions(
  jobs: SearchJob[],
  query: string,
  extra: { companies?: string[] } = {},
  limit = 8,
): HomeSearchSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const titles: HomeSearchSuggestion[] = [];
  const companies: HomeSearchSuggestion[] = [];
  const categories: HomeSearchSuggestion[] = [];
  const seen = new Set<string>();
  const push = (
    bucket: HomeSearchSuggestion[],
    kind: HomeSearchSuggestion["kind"],
    label: string | null | undefined,
    categorySlug?: string,
  ) => {
    const trimmed = (label || "").trim();
    if (!trimmed || !trimmed.toLowerCase().includes(q)) return;
    const key = `${kind}:${trimmed.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    bucket.push({ kind, label: trimmed, categorySlug });
  };

  for (const hub of CATEGORY_HUBS) push(categories, "category", hub.label, hub.slug);
  for (const name of extra.companies || []) push(companies, "company", name);
  for (const job of jobs) {
    push(titles, "title", job.title);
    push(companies, "company", job.company);
    const hub = resolveCategoryHub(job);
    if (hub) push(categories, "category", hub.label, hub.slug);
  }

  const mixed: HomeSearchSuggestion[] = [];
  const buckets = [titles, companies, categories];
  let added = true;
  while (mixed.length < limit && added) {
    added = false;
    for (const bucket of buckets) {
      const next = bucket.shift();
      if (!next) continue;
      mixed.push(next);
      added = true;
      if (mixed.length >= limit) break;
    }
  }
  return mixed;
}
