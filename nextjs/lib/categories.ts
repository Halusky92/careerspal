/**
 * CareersPal category hubs. Title is the source of truth; DB category is a fallback.
 */

import type { BoardTier } from "./boardAccess";
import { isEarlyAccessListing, listingsForViewer } from "./listingWindow";
import { isOnNicheJob } from "./nicheScope";

export type CategorySlug =
  | "operations"
  | "systems"
  | "automation"
  | "revops"
  | "product-ops"
  | "chief-of-staff";

export type CategoryHub = {
  slug: CategorySlug;
  label: string;
  dbCategories: string[];
  titlePatterns: RegExp[];
  intro: string;
};

export const CATEGORY_HUBS: CategoryHub[] = [
  {
    slug: "operations",
    label: "Operations",
    dbCategories: ["Operations"],
    titlePatterns: [
      /\boperations\b/i,
      /\bbizops\b/i,
      /\bbiz ops\b/i,
      /\bbusiness operations\b/i,
      /\bstrategy (and|&) operations\b/i,
      /\bops\b/i,
    ],
    intro: "Business operations, process, and operational leadership.",
  },
  {
    slug: "systems",
    label: "Systems",
    dbCategories: ["Systems Design"],
    titlePatterns: [/\bbusiness systems\b/i, /\bsystems analyst\b/i, /\bsystems architect\b/i],
    intro: "Business systems, workflows, and internal operating systems.",
  },
  {
    slug: "automation",
    label: "Automation",
    dbCategories: ["Automation"],
    titlePatterns: [/\bworkflow automation\b/i, /\bautomation (engineer|specialist|manager|lead|ops)\b/i, /\binternal tools\b/i],
    intro: "Automation, integrations, and internal tools.",
  },
  {
    slug: "revops",
    label: "RevOps",
    dbCategories: ["Marketing & Growth Ops"],
    titlePatterns: [
      /\brevops\b/i,
      /\brevenue operations\b/i,
      /\bsales operations\b/i,
      /\bsales ops\b/i,
      /\bmarketing operations\b/i,
      /\bmarketing ops\b/i,
      /\bgtm operations\b/i,
      /\bgtm ops\b/i,
      /\bgo-to-market operations\b/i,
      /\bprogram manager\b.{0,80}\b(?:gtm|go-to-market)\b|\b(?:gtm|go-to-market)\b.{0,80}\bprogram manager\b/i,
      /\bcustomer operations\b/i,
      /\bcustomer success operations\b/i,
      /\bcs ops\b/i,
      /\bdeal desk\b/i,
    ],
    intro: "Revenue, sales, marketing, and GTM operations.",
  },
  {
    slug: "product-ops",
    label: "Product Ops",
    dbCategories: ["Product Management"],
    titlePatterns: [/\bproduct ops\b/i, /\bproduct operations\b/i],
    intro: "Product operations and product workflow roles.",
  },
  {
    slug: "chief-of-staff",
    label: "Chief of Staff",
    dbCategories: ["Executive & Staff"],
    titlePatterns: [/\bchief of staff\b/i, /\bfounder'?s associate\b/i, /\bceo office\b/i],
    intro: "Chief of Staff and office-of-the-CEO execution roles.",
  },
];

const HUB_MATCH_ORDER: CategorySlug[] = [
  "revops",
  "product-ops",
  "chief-of-staff",
  "automation",
  "systems",
  "operations",
];

export const CATEGORY_SLUGS: CategorySlug[] = CATEGORY_HUBS.map((c) => c.slug);

export const getCategoryHub = (slug: string): CategoryHub | null =>
  CATEGORY_HUBS.find((c) => c.slug === slug) || null;

export const getCategoryHubForDbCategory = (dbCategory: string): CategoryHub | null => {
  const needle = (dbCategory || "").trim();
  if (!needle) return null;
  return CATEGORY_HUBS.find((hub) => hub.dbCategories.some((c) => c.trim() === needle)) || null;
};

const titleHitsHub = (title: string, hub: CategoryHub) => hub.titlePatterns.some((re) => re.test(title));

export function resolveCategoryHub(job: {
  title?: string | null;
  category?: string | null;
  description?: string | null;
}): CategoryHub | null {
  const title = (job.title || "").trim();
  for (const slug of HUB_MATCH_ORDER) {
    const hub = getCategoryHub(slug);
    if (hub && title && titleHitsHub(title, hub)) return hub;
  }
  const fromDb = getCategoryHubForDbCategory(job.category || "");
  if (fromDb) return fromDb;
  // A public niche title still belongs in one hub when the stored category is Other.
  // A generic GTM Engineer title needs the posting.
  if (isOnNicheJob({ title: job.title, category: job.category, description: job.description })) {
    return getCategoryHub("operations");
  }
  return null;
}

/** Public hub label (Operations, RevOps, …). Hides internal DB names like Systems Design. */
export function publicCategoryLabel(job: { title?: string | null; category?: string | null }): string | null {
  return resolveCategoryHub(job)?.label || null;
}

export function jobMatchesHub(job: { title?: string | null; category?: string | null }, hub: CategoryHub): boolean {
  return resolveCategoryHub(job)?.slug === hub.slug;
}

/** Counts for the jobs this visitor can actually open, not the first painted page. */
export function categoryCountsForJobs(jobs: Array<{ title?: string | null; category?: string | null }>) {
  const counts: Record<string, number> = { "All Roles": jobs.length };
  for (const hub of CATEGORY_HUBS) counts[hub.slug] = 0;
  for (const job of jobs) {
    const slug = resolveCategoryHub(job)?.slug;
    if (slug) counts[slug] += 1;
  }
  return counts;
}

type CountedJob = {
  title?: string | null;
  category?: string | null;
  timestamp?: number | null;
  publishedAt?: string | null;
  published_at?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
};

/** Open roles for this tier. Early roles stay in the count beside them. */
export function categoryAvailability(jobs: CountedJob[], tier: BoardTier, now = Date.now()) {
  const open = categoryCountsForJobs(listingsForViewer(jobs, tier, now));
  const early: Record<string, number> = {};
  for (const hub of CATEGORY_HUBS) early[hub.slug] = 0;
  if (tier !== "paid") {
    for (const job of jobs) {
      if (!isEarlyAccessListing(job, now)) continue;
      const slug = resolveCategoryHub(job)?.slug;
      if (slug) early[slug] += 1;
    }
  }
  return { open, early };
}

/** Roles still marked early in the selected categories. No selection has no count. */
export function earlyCountForCategory(
  early: Record<string, number> | null | undefined,
  category?: string | null,
): number | null {
  const slugs = boardCategorySlugs(category);
  if (!early || slugs.length === 0) return null;
  return slugs.reduce((sum, slug) => sum + (early[slug] || 0), 0);
}

/** Public labels for the categories on screen, in hub order. */
export function boardCategoryLabel(category?: string | null): string | null {
  const labels = boardCategorySlugs(category)
    .map((slug) => getCategoryHub(slug)?.label)
    .filter((label): label is string => Boolean(label));
  if (labels.length === 0) return null;
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

export function resolveCategoryParam(raw?: string | null): string {
  const value = (raw || "").trim();
  if (!value || value === "All Roles") return "All Roles";
  const bySlug = getCategoryHub(value);
  if (bySlug) return bySlug.slug;
  const byDb = getCategoryHubForDbCategory(value);
  if (byDb) return byDb.slug;
  return "All Roles";
}

/** One hub, a comma-separated list, or "All Roles". Slugs stay in hub order so the URL is stable. */
export function normalizeBoardCategory(raw?: string | null): string {
  const value = (raw || "").trim();
  if (!value || value === "All Roles") return "All Roles";
  const slugs = new Set<string>();
  for (const part of value.split(/[,|]/)) {
    const slug = resolveCategoryParam(part.trim());
    if (slug !== "All Roles") slugs.add(slug);
  }
  if (slugs.size === 0) return "All Roles";
  return CATEGORY_HUBS.map((hub) => hub.slug).filter((slug) => slugs.has(slug)).join(",");
}

export function boardCategorySlugs(category?: string | null): CategorySlug[] {
  const normalized = normalizeBoardCategory(category);
  if (normalized === "All Roles") return [];
  return normalized.split(",").filter((slug): slug is CategorySlug => Boolean(getCategoryHub(slug)));
}

/** A job matches when it is in any selected category. No selection matches every job. */
export function jobMatchesBoardCategory(
  job: { title?: string | null; category?: string | null },
  category?: string | null,
): boolean {
  const slugs = boardCategorySlugs(category);
  if (slugs.length === 0) return true;
  const match = resolveCategoryHub(job)?.slug;
  return match ? slugs.includes(match) : false;
}

export function parseAlertQuery(raw?: string | null): string[] {
  const value = (raw || "").trim();
  if (!value || value.toLowerCase() === "all" || value === "All Roles") return ["all"];
  const parts = value.split(/[,+|]/).map((part) => part.trim()).filter(Boolean);
  const slugs = [
    ...new Set(
      parts
        .map((part) => getCategoryHub(part)?.slug || getCategoryHubForDbCategory(part)?.slug || "")
        .filter(Boolean),
    ),
  ];
  if (slugs.length === 0) return ["all"];
  if (slugs.length >= CATEGORY_HUBS.length) return ["all"];
  return slugs;
}

export function serializeAlertQuery(slugs: string[]): string {
  if (slugs.includes("all") || slugs.length === 0 || slugs.length >= CATEGORY_HUBS.length) return "all";
  return [...new Set(slugs)].join(",");
}

export function formatAlertQueryLabel(raw?: string | null): string {
  const slugs = parseAlertQuery(raw);
  if (slugs.includes("all")) return "All categories";
  return slugs.map((slug) => getCategoryHub(slug)?.label || slug).join(", ");
}

export function jobMatchesAlertQuery(job: { title?: string | null; category?: string | null }, query: string): boolean {
  const slugs = parseAlertQuery(query);
  if (slugs.includes("all")) return true;
  return slugs.some((slug) => {
    const hub = getCategoryHub(slug);
    return hub ? jobMatchesHub(job, hub) : false;
  });
}
