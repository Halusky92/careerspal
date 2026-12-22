import { Job } from "../types";
import { detectAndParseSalaryForGreenhouse, parseSalaryFromText, type SalaryPeriod } from "./sourcing/normalization/salary";
import { salaryPlaceHint } from "./formatSalary";
import { CATEGORY_FILTER_LABELS } from "../constants";
import { displayJobTitle } from "./displayTitle";
import { CATEGORY_HUBS, resolveCategoryHub, type CategorySlug } from "./categories";
import { createJobSlug } from "./jobs";
import { operationsProgramManagerTitleMatches } from "./operationsFamilyTitles";
import { salaryRoleMinForSlug } from "./seoAvailability";

export type SalaryBucket = {
  category: string;
  label: string;
  count: number;
  min: number;
  max: number;
  median: number;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (!sorted.length) return 0;
  if (sorted.length % 2 === 0) return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  return sorted[mid];
}

function toYear(amount: number, period: SalaryPeriod | string | null | undefined) {
  if (period === "month") return amount * 12;
  if (period === "hour") return amount * 2080;
  if (period === "day") return amount * 260;
  return amount;
}

function yearlyRange(job: {
  salary?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
}): { low: number; high: number; mid: number } | null {
  const columnCurrency = (job.salaryCurrency || "USD").toUpperCase();
  const monthly = /\b(?:month|hour|day)\b/i.test(job.salary || "");
  if (
    !monthly &&
    columnCurrency === "USD" &&
    typeof job.salaryMin === "number" &&
    typeof job.salaryMax === "number" &&
    job.salaryMin > 0 &&
    job.salaryMax > job.salaryMin
  ) {
    return { low: job.salaryMin, high: job.salaryMax, mid: (job.salaryMin + job.salaryMax) / 2 };
  }
  const blob = `${job.salary || ""}\n${job.description || ""}`;
  const official = detectAndParseSalaryForGreenhouse(blob, salaryPlaceHint(job));
  if (official.salary_currency && official.salary_currency !== "USD") return null;
  if (official.salary_parse_notes.includes("multiple_salary_bands")) return null;
  const fromStored = parseSalaryFromText(job.salary || "");
  const parsed =
    official.salary_present && official.salary_currency === "USD"
      ? official
      : fromStored.salary_present && (!fromStored.salary_currency || fromStored.salary_currency === "USD")
        ? fromStored
        : official;
  if (!parsed.salary_present) return null;
  if (parsed.salary_currency && parsed.salary_currency !== "USD") return null;
  const min = parsed.salary_amount_min;
  const max = parsed.salary_amount_max;
  if (min == null && max == null) return null;
  const low = toYear(min ?? max ?? 0, parsed.salary_period);
  const high = toYear(max ?? min ?? 0, parsed.salary_period);
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  return { low: Math.min(low, high), high: Math.max(low, high), mid: (low + high) / 2 };
}

function yearlyAmount(job: {
  salary?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
}): number | null {
  return yearlyRange(job)?.mid ?? null;
}

/** USD yearly range already parsed for salary insights. Other currencies stay out. */
export function usdYearlyRange(job: {
  salary?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
}): { low: number; high: number; mid: number } | null {
  return yearlyRange(job);
}

export function salaryBucketsFromJobs(
  jobs: Array<Pick<Job, "salary" | "description" | "category" | "location" | "remotePolicy">>,
): SalaryBucket[] {
  const byCat = new Map<string, number[]>();
  jobs.forEach((job) => {
    const amount = yearlyAmount(job);
    if (amount == null) return;
    const key = job.category || "Operations";
    const list = byCat.get(key) || [];
    list.push(amount);
    byCat.set(key, list);
  });
  const out: SalaryBucket[] = [];
  byCat.forEach((amounts, category) => {
    if (amounts.length < 3) return;
    out.push({
      category,
      label: CATEGORY_FILTER_LABELS[category] || category,
      count: amounts.length,
      min: Math.min(...amounts),
      max: Math.max(...amounts),
      median: median(amounts),
    });
  });
  return out.sort((a, b) => b.count - a.count);
}

/** A role page needs this many USD listing midpoints. Below that, the role stays off the list. */
export const SALARY_ROLE_MIN = 3;

function salaryGroupMin(stem: string, hubSlug: string) {
  const base = slugify(stem) || "role";
  return Math.min(salaryRoleMinForSlug(base), salaryRoleMinForSlug(`${hubSlug}-${base}`));
}

export type SalaryBarKind = "middle" | "observed";

export type SalaryListing = {
  id?: string | null;
  title?: string | null;
  description?: string | null;
  salary?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  category?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  company?: string | null;
  postedAt?: number | null;
  /** When this listing was last written. The source post date is not this. */
  updatedAt?: number | null;
};

export type SalarySpread = {
  median: number;
  barLow: number;
  barHigh: number;
  barKind: SalaryBarKind;
  lowTail: number | null;
  highTail: number | null;
};

export type SalaryRoleSummary = SalarySpread & {
  slug: string;
  label: string;
  categorySlug: CategorySlug;
  categoryLabel: string;
  count: number;
  companies: number;
};

export type SalaryExperienceRow = SalarySpread & {
  id: "junior" | "mid" | "senior" | "lead";
  label: string;
  count: number;
};

export type SalaryBin = { start: number; end: number; count: number };

export type SalaryOpenJob = {
  id: string;
  title: string;
  company: string;
  salaryText: string;
  href: string;
};

export type SalaryRolePage = SalaryRoleSummary & {
  bins: SalaryBin[];
  experience: SalaryExperienceRow[];
  jobs: SalaryOpenJob[];
  newestAt: number | null;
  oldestAt: number | null;
};

export type SalaryCategoryBlock = {
  slug: CategorySlug;
  label: string;
  /** Every listing in this category with a USD range, including titles that never become a row. */
  count: number;
  median: number;
  /** Listings that are actually drawn as role rows. */
  listedCount: number;
  listedMedian: number;
  axisMax: number;
  roles: SalaryRoleSummary[];
};

export type SalaryIndex = {
  postings: number;
  companies: number;
  median: number;
  newestAt: number | null;
  categories: SalaryCategoryBlock[];
};

const LEVEL_PREFIX = /^(senior|sr\.?|junior|jr\.?|lead|staff|principal|associate)\s+/i;
const BARE_RANK = /^(vice president|vp|svp|evp|director|manager|head|lead|specialist|analyst|associate|coordinator)$/i;

function isBareRank(value: string) {
  return BARE_RANK.test(value.trim());
}

function stripLeadingLevel(value: string) {
  let text = value.trim();
  for (let i = 0; i < 3; i += 1) {
    const next = text.replace(LEVEL_PREFIX, "").trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

function quantile(sorted: number[], p: number) {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return Math.round(sorted[0]);
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  if (lo === hi) return Math.round(sorted[lo]);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo));
}

function spreadOf(values: number[]): SalarySpread {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mid = median(sorted);
  if (n >= 4) {
    return {
      median: mid,
      barLow: quantile(sorted, 0.25),
      barHigh: quantile(sorted, 0.75),
      barKind: "middle",
      lowTail: n >= 10 ? quantile(sorted, 0.1) : null,
      highTail: n >= 10 ? quantile(sorted, 0.9) : null,
    };
  }
  return {
    median: mid,
    barLow: Math.round(sorted[0] ?? 0),
    barHigh: Math.round(sorted[n - 1] ?? 0),
    barKind: "observed",
    lowTail: null,
    highTail: null,
  };
}

export function salaryRoleStem(title?: string | null) {
  let text = displayJobTitle(title);
  text = text.replace(/\([^)]*\)/g, " ");
  text = text.replace(/\s*[|].*$/, "");
  text = text.replace(/\s+[-–—]\s+.*$/, "");
  text = stripLeadingLevel(text.replace(/\s+/g, " ").trim());
  const comma = text.match(/^(.*?)\s*,\s*(.+)$/);
  if (comma) {
    const left = comma[1].trim();
    // "Director, Revenue Operations" is a role. "Revenue Operations Manager, Remote" is not two roles.
    text = isBareRank(left) ? text : left;
  }
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function inferLevel(title: string): SalaryExperienceRow["id"] | "unknown" {
  const t = title.toLowerCase();
  if (t.includes("intern") || t.includes("junior") || t.includes("jr")) return "junior";
  if (t.includes("principal") || t.includes("head") || t.includes("director") || t.includes("vp ")) return "lead";
  if (t.includes("lead") || t.includes("staff")) return "lead";
  if (t.includes("senior") || t.includes("sr")) return "senior";
  if (t.includes("mid")) return "mid";
  return "unknown";
}

const LEVEL_LABEL: Record<SalaryExperienceRow["id"], string> = {
  junior: "Entry level",
  mid: "Mid level",
  senior: "Senior",
  lead: "Lead",
};

function axisCeiling(peak: number) {
  if (!Number.isFinite(peak) || peak <= 0) return 100000;
  const step = peak <= 150000 ? 25000 : 50000;
  return Math.max(step, Math.ceil(peak / step) * step);
}

function binsFor(mids: number[]): SalaryBin[] {
  if (mids.length < 4) return [];
  const min = Math.min(...mids);
  const max = Math.max(...mids);
  let width = max - min <= 40000 ? 10000 : 20000;
  const build = () => {
    const start = Math.floor(min / width) * width;
    let end = Math.ceil(max / width) * width;
    if (end <= start) end = start + width;
    const bins: SalaryBin[] = [];
    for (let cursor = start; cursor < end; cursor += width) {
      const top = cursor + width;
      const last = top >= end;
      bins.push({
        start: cursor,
        end: top,
        count: mids.filter((value) => value >= cursor && (last ? value <= max : value < top)).length,
      });
    }
    return bins;
  };
  let bins = build();
  while (bins.length > 12) {
    width *= 2;
    bins = build();
  }
  return bins;
}

type Point = {
  id: string;
  title: string;
  company: string;
  salaryText: string;
  mid: number;
  postedAt: number | null;
  updatedAt: number | null;
  hubSlug: CategorySlug;
  hubLabel: string;
  stem: string;
  level: SalaryExperienceRow["id"] | "unknown";
};

function instantMs(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** The later of the last write and the source post date. A 2025 source stamp is not the update. */
export function salaryTouchMs(job: { postedAt?: number | null; updatedAt?: number | null }): number | null {
  const posted = instantMs(job.postedAt);
  const updated = instantMs(job.updatedAt);
  if (posted == null) return updated;
  if (updated == null) return posted;
  return Math.max(posted, updated);
}

function newestTouch(values: Array<number | null>): number | null {
  const dates = values.filter((value): value is number => value != null);
  return dates.length ? Math.max(...dates) : null;
}

function pointsFrom(jobs: SalaryListing[]): Point[] {
  const points: Point[] = [];
  for (const job of jobs) {
    const range = yearlyRange(job);
    if (!range) continue;
    const hub = resolveCategoryHub(job);
    const stem = salaryRoleStem(job.title);
    if (!hub || !stem) continue;
    const title = displayJobTitle(job.title) || stem;
    // The Program Manager salary page uses the same Operations-family titles as the job hub.
    if (/^program manager$/i.test(stem) && !operationsProgramManagerTitleMatches(title)) continue;
    points.push({
      id: (job.id || "").trim(),
      title,
      company: (job.company || "").trim(),
      salaryText: (job.salary || "").trim(),
      mid: range.mid,
      postedAt: instantMs(job.postedAt),
      updatedAt: instantMs(job.updatedAt),
      hubSlug: hub.slug,
      hubLabel: hub.label,
      stem,
      level: inferLevel(title),
    });
  }
  return points;
}

function companyCount(points: Point[]) {
  return new Set(points.map((point) => point.company.toLowerCase()).filter(Boolean)).size;
}

type RoleGroup = {
  slug: string;
  label: string;
  categorySlug: CategorySlug;
  categoryLabel: string;
  points: Point[];
};

function roleGroups(points: Point[]): RoleGroup[] {
  const grouped = new Map<string, Point[]>();
  for (const point of points) {
    const key = `${point.hubSlug}\n${point.stem.toLowerCase()}`;
    const list = grouped.get(key) || [];
    list.push(point);
    grouped.set(key, list);
  }
  const used = new Set<string>();
  const roles: RoleGroup[] = [];
  const lists = [...grouped.values()]
    .filter((list) => list.length >= salaryGroupMin(list[0].stem, list[0].hubSlug))
    .sort((a, b) => a[0].stem.localeCompare(b[0].stem) || a[0].hubSlug.localeCompare(b[0].hubSlug));
  for (const list of lists) {
    const label = list[0].stem;
    if (isBareRank(label)) continue;
    let slug = slugify(label) || "role";
    if (used.has(slug)) slug = `${list[0].hubSlug}-${slug}`;
    let n = 2;
    const base = slug;
    while (used.has(slug)) {
      slug = `${base}-${n}`;
      n += 1;
    }
    used.add(slug);
    roles.push({
      slug,
      label,
      categorySlug: list[0].hubSlug,
      categoryLabel: list[0].hubLabel,
      points: list,
    });
  }
  return roles;
}

function summaryOf(role: RoleGroup): SalaryRoleSummary {
  return {
    slug: role.slug,
    label: role.label,
    categorySlug: role.categorySlug,
    categoryLabel: role.categoryLabel,
    count: role.points.length,
    companies: companyCount(role.points),
    ...spreadOf(role.points.map((point) => point.mid)),
  };
}

function payFacts(jobs: SalaryListing[]) {
  const facts: { mid: number; company: string; touchedAt: number | null }[] = [];
  for (const job of jobs) {
    const range = yearlyRange(job);
    if (!range) continue;
    facts.push({
      mid: range.mid,
      company: (job.company || "").trim(),
      touchedAt: salaryTouchMs(job),
    });
  }
  return facts;
}

export function salaryIndexFromJobs(jobs: SalaryListing[]): SalaryIndex {
  const facts = payFacts(jobs);
  const points = pointsFrom(jobs);
  const groups = roleGroups(points);
  const categories: SalaryCategoryBlock[] = [];
  for (const hub of CATEGORY_HUBS) {
    const inHub = points.filter((point) => point.hubSlug === hub.slug);
    const hubRoleGroups = groups.filter((role) => role.categorySlug === hub.slug);
    const hubRoles = hubRoleGroups
      .map(summaryOf)
      .sort((a, b) => b.median - a.median || b.count - a.count);
    if (!hubRoles.length) continue;
    const mids = inHub.map((point) => point.mid);
    const listedMids = hubRoleGroups.flatMap((role) => role.points.map((point) => point.mid));
    const peak = Math.max(...hubRoles.map((role) => role.barHigh), ...listedMids, 0);
    categories.push({
      slug: hub.slug,
      label: hub.label,
      count: inHub.length,
      median: median(mids),
      listedCount: listedMids.length,
      listedMedian: listedMids.length ? median(listedMids) : 0,
      axisMax: axisCeiling(peak),
      roles: hubRoles,
    });
  }
  categories.sort((a, b) => b.count - a.count);
  return {
    postings: facts.length,
    companies: new Set(facts.map((fact) => fact.company.toLowerCase()).filter(Boolean)).size,
    median: facts.length ? median(facts.map((fact) => fact.mid)) : 0,
    newestAt: newestTouch(facts.map((fact) => fact.touchedAt)),
    categories,
  };
}

export function salaryRoleFromJobs(jobs: SalaryListing[], slug: string): SalaryRolePage | null {
  const want = (slug || "").trim().toLowerCase();
  if (!want) return null;
  const role = roleGroups(pointsFrom(jobs)).find((item) => item.slug === want);
  if (!role) return null;
  const summary = summaryOf(role);
  const byLevel = new Map<SalaryExperienceRow["id"], number[]>();
  for (const point of role.points) {
    if (point.level === "unknown") continue;
    const list = byLevel.get(point.level) || [];
    list.push(point.mid);
    byLevel.set(point.level, list);
  }
  const experience: SalaryExperienceRow[] = [];
  if (byLevel.size >= 2) {
    for (const id of ["junior", "mid", "senior", "lead"] as const) {
      const mids = byLevel.get(id);
      if (!mids?.length) continue;
      experience.push({ id, label: LEVEL_LABEL[id], count: mids.length, ...spreadOf(mids) });
    }
  }
  const jobsOut = [...role.points]
    .filter((point) => point.id)
    .sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0))
    .slice(0, 12)
    .map((point) => ({
      id: point.id,
      title: point.title,
      company: point.company,
      salaryText: point.salaryText,
      href: `/jobs/${createJobSlug({ id: point.id, title: point.title || role.label })}`,
    }));
  const touched = role.points.map((point) => salaryTouchMs(point)).filter((value): value is number => value != null);
  return {
    ...summary,
    bins: binsFor(role.points.map((point) => point.mid)),
    experience,
    jobs: jobsOut,
    newestAt: touched.length ? Math.max(...touched) : null,
    oldestAt: touched.length ? Math.min(...touched) : null,
  };
}
