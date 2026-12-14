import { resolveCategoryHub, type CategorySlug } from "./categories";
import { formatSalaryDisplay } from "./formatSalary";
import { createCompanySlug } from "./jobs";
import { isNotCompanyWebsiteHost, chooseDisplayedLogo, isDirectoryLogo, officialWebsiteUrl } from "./companyLogoUrl";
import { isSourcedJobOrigin } from "./sourcing/origin";
import { jobMatchesLocationQuery } from "./locationFilter";
import { parseSalaryFromText, type SalaryPeriod } from "./sourcing/normalization/salary";
import { shownWorkMode } from "./workMode";

export type BoardCompany = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string;
  website: string;
  description: string;
  location: string;
  verified: boolean;
  liveRoles: number;
  hubs: CategorySlug[];
  remote: boolean;
  hybrid: boolean;
  /** One currency only. Empty when this company has no listed salary. */
  salaryLabel: string;
  salaryHigh: number | null;
  salaryLow: number | null;
  locationsBlob: string;
  remotePolicyBlob: string;
};

export const plainCompanyText = (value: string) =>
  value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const decodeCompanyEntities = (value: string) =>
  value
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_match, digits) => {
      const code = Number(digits);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");

/** Stored company copy sometimes still has HTML entities. Show it as readable text. */
export const readableCompanyText = (value: string) => plainCompanyText(decodeCompanyEntities(value || ""));

export const isBoilerplateDescription = (value?: string | null) => {
  const t = (value || "").toLowerCase();
  if (!t.trim()) return false;
  return (
    t.includes("greenhouse is more than a hiring platform") ||
    t.includes("greenhouse is the talent operating system") ||
    t.includes("complete hiring ecosystem") ||
    t.includes("hiring platform that helps companies") ||
    t.includes("structured hiring") && t.includes("greenhouse") ||
    t.includes("applicant tracking") && t.includes("greenhouse") ||
    t.includes("talent operating system") ||
    /\bgreenhouse software\b/.test(t) ||
    /\bgreenhouse\.io\b/.test(t) ||
    t.includes("coming soon") ||
    isStorefrontPromo(t) ||
    isProductPlanBlurb(t) ||
    isHomepageTagline(t) ||
    isAtsMarketingCopy(t)
  );
};

/** A default ATS sales blurb is not what the employer does. */
export function isAtsMarketingCopy(value?: string | null) {
  const text = (value || "").toLowerCase();
  if (!text.trim()) return false;
  if (text.includes("find, nurture, and hire")) return true;
  const leverPitch = /\blever\b/.test(text) && /\b(recruiting software|book a demo|hiring results)\b/.test(text);
  const ashbyPitch = /\bashby\b/.test(text) && /\b(all-in-one recruiting|book a demo)\b/.test(text);
  return leverPitch || ashbyPitch;
}

/** A short product slogan is not an employer description. A factual sentence stays. */
export function isHomepageTagline(value?: string | null) {
  const text = (value || "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 220) return false;
  if (/\b(is a|is an|we are|we build|we help|provides|founded|company that|helps)\b/i.test(text)) return false;
  return (
    /^(your |build |the ai |explore |discover |meet )/i.test(text) ||
    /\b(ai workspace|orchestration platform|get more done)\b/i.test(text)
  );
}

/** A product or plan advertisement is not a company description. */
export function isProductPlanBlurb(value?: string | null) {
  const text = (value || "").toLowerCase();
  if (!text.trim()) return false;
  const shopPlan = /\b(explore|shop|enroll in|compare)\b/.test(text) && /\b(plans?|premiums?)\b/.test(text);
  const medicareOffer = /\bmedicare advantage\b/.test(text) && /\b(20\d{2}|ppo|premium|otc|rewards)\b/.test(text);
  return shopPlan || medicareOffer;
}

/** A retail homepage blurb, whatever the brand is. */
export function isStorefrontPromo(value?: string | null) {
  const text = (value || "").toLowerCase();
  const shop = /\b(?:shop|visit|welcome to|join)\s+(?:www\.)?[a-z0-9-]+\.(?:com|co|io|ai|org)\b/.test(text);
  const promo = /\b(free shipping|free delivery|low prices|start your free|no order minimum)\b/.test(text);
  return shop && promo;
}

const PROMO_BRAND = /\b(?:shop|visit|welcome to|join)\s+(?:www\.)?([a-z0-9-]+)\.(?:com|co|io|ai|org)\b/i;

function brandKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function siteHost(pageUrl?: string | null) {
  try {
    return new URL(pageUrl || "").hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function hostKey(pageUrl?: string | null) {
  return siteHost(pageUrl).split(".")[0] || "";
}

/** A homepage blurb that sells a different company's storefront. */
export function isForeignCompanyBlurb(description?: string | null, companyName?: string | null, pageUrl?: string | null) {
  const brand = brandKey((description || "").match(PROMO_BRAND)?.[1] || "");
  if (!brand) return false;
  const name = brandKey(companyName || "");
  const host = brandKey(hostKey(pageUrl));
  if (name && (name.includes(brand) || brand.includes(name))) return false;
  if (host && (host === brand || host.includes(brand) || brand.includes(host))) return false;
  return true;
}

/** The fetched page landed on a different site than the company URL. */
export function landedOnAnotherHost(requestedUrl?: string | null, landedUrl?: string | null) {
  const requested = siteHost(requestedUrl);
  const landed = siteHost(landedUrl);
  if (!requested || !landed) return false;
  return requested !== landed && !requested.endsWith(`.${landed}`) && !landed.endsWith(`.${requested}`);
}

/** "Shop walmart.com" copied from a different site than the one we fetched. */
export function blurbConflictsWithHost(description?: string | null, pageUrl?: string | null) {
  return isForeignCompanyBlurb(description, "", pageUrl) || isStorefrontPromo(description);
}

export const publicCompanyHost = (value?: string | null) => {
  const host = companyHost(value);
  if (!host || isNotCompanyWebsiteHost(host)) return "";
  return host;
};

export const companyHost = (value?: string | null) => {
  const raw = (value || "").trim();
  if (!raw || raw === "#") return "";
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return raw.replace(/^https?:\/\//, "").replace(/^www\./, "");
  }
};

export function companyMatchesLocation(company: BoardCompany, query: string): boolean {
  return jobMatchesLocationQuery(
    { location: `${company.location || ""} ${company.locationsBlob || ""}`, remotePolicy: company.remotePolicyBlob || "" },
    query,
  );
}

const CURRENCY_PREFIX: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
  CHF: "CHF ",
};

function annualAmount(amount: number, period: SalaryPeriod | null) {
  if (period === "hour") return amount * 2080;
  if (period === "day") return amount * 260;
  if (period === "month") return amount * 12;
  return amount;
}

/** The listed range inside the currency that appears most. Other currencies stay out of the label. */
export function companySalarySpan(texts: Array<string | null | undefined>): { label: string; high: number | null; low: number | null } {
  const bands: { currency: string; low: number; high: number }[] = [];
  for (const text of texts) {
    const parsed = parseSalaryFromText(text || "");
    const currency = (parsed.salary_currency || "").toUpperCase();
    const min = parsed.salary_amount_min;
    const max = parsed.salary_amount_max ?? min;
    const lo = min ?? max;
    if (!currency || lo == null || max == null) continue;
    if (!parsed.salary_period && Math.max(lo, max) < 1000) continue;
    bands.push({
      currency,
      low: annualAmount(Math.min(lo, max), parsed.salary_period),
      high: annualAmount(Math.max(lo, max), parsed.salary_period),
    });
  }
  if (bands.length === 0) return { label: "", high: null, low: null };
  const grouped = new Map<string, { currency: string; low: number; high: number }[]>();
  for (const band of bands) {
    const list = grouped.get(band.currency) || [];
    list.push(band);
    grouped.set(band.currency, list);
  }
  const chosen = [...grouped.values()].sort(
    (a, b) => b.length - a.length || Math.max(...b.map((row) => row.high)) - Math.max(...a.map((row) => row.high)),
  )[0];
  const low = Math.min(...chosen.map((row) => row.low));
  const high = Math.max(...chosen.map((row) => row.high));
  const prefix = CURRENCY_PREFIX[chosen[0].currency] || `${chosen[0].currency} `;
  const raw = low === high ? `${prefix}${Math.round(low)} a year` : `${prefix}${Math.round(low)} - ${prefix}${Math.round(high)} a year`;
  const label = formatSalaryDisplay(raw);
  return { label: label === "Salary listed" ? "" : label, high, low };
}

function appendPlace(blob: string, next?: string | null) {
  const piece = (next || "").replace(/\s+/g, " ").trim();
  if (!piece) return blob;
  if (!blob) return piece;
  if (blob.split("\n").includes(piece)) return blob;
  return `${blob}\n${piece}`;
}

/** Same key the company list uses: stored slug, otherwise the slug of the name. */
export function companyRoleKey(job: { company?: string | null; companySlug?: string | null }) {
  const slug = (job.companySlug || "").trim();
  if (slug && slug !== "undefined" && slug !== "null") return slug.toLowerCase();
  const name = (job.company || "").trim();
  if (!name) return "";
  return createCompanySlug({ name }).toLowerCase();
}

/** Roles on the board for this company. Zero when the company cannot be identified. */
export function countCompanyRoles(
  jobs: Array<{ company?: string | null; companySlug?: string | null }>,
  job: { company?: string | null; companySlug?: string | null },
) {
  const key = companyRoleKey(job);
  const name = (job.company || "").trim().toLowerCase();
  if (!key && !name) return 0;
  return jobs.reduce((sum, item) => {
    const sameKey = Boolean(key) && companyRoleKey(item) === key;
    const sameName = Boolean(name) && (item.company || "").trim().toLowerCase() === name;
    return sameKey || sameName ? sum + 1 : sum;
  }, 0);
}

/** The companies-list count for this role. Null when that company is not on the list. */
export function liveRolesForCompany(
  companies: Array<{ slug: string; name: string; liveRoles: number }>,
  job: { company?: string | null; companySlug?: string | null },
) {
  const key = companyRoleKey(job);
  if (!key) return null;
  const name = (job.company || "").trim().toLowerCase();
  const total = companies.reduce((sum, company) => {
    const sameSlug = company.slug.trim().toLowerCase() === key;
    const sameName = Boolean(name) && company.name.trim().toLowerCase() === name;
    return sameSlug || sameName ? sum + company.liveRoles : sum;
  }, 0);
  return total > 0 ? total : null;
}

export function formatLiveRoleCount(count: number | null | undefined) {
  if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return null;
  const roles = Math.floor(count);
  return `${roles.toLocaleString("en-US")} live ${roles === 1 ? "role" : "roles"}`;
}

export function addJobToCompany(
  current: BoardCompany | undefined,
  input: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    website?: string | null;
    description?: string | null;
    location?: string | null;
    verified?: boolean | null;
    jobTitle?: string | null;
    jobCategory?: string | null;
    jobLocation?: string | null;
    jobRemotePolicy?: string | null;
    jobSalary?: string | null;
    jobDescription?: string | null;
  },
): BoardCompany {
  const hub = resolveCategoryHub({ title: input.jobTitle, category: input.jobCategory });
  const mode = shownWorkMode({
    title: input.jobTitle,
    location: input.jobLocation,
    remotePolicy: input.jobRemotePolicy,
    description: input.jobDescription,
  });
  const salaries = ((current as BoardCompany & { salaryTexts?: string[] } | undefined)?.salaryTexts || []).concat(
    input.jobSalary ? [input.jobSalary] : [],
  );
  const pay = companySalarySpan(salaries);
  const applyPay = (company: BoardCompany & { salaryTexts?: string[] }) => {
    company.salaryTexts = salaries;
    company.salaryLabel = pay.label;
    company.salaryHigh = pay.high;
    company.salaryLow = pay.low;
    if (mode === "Remote") company.remote = true;
    if (mode === "Hybrid") company.hybrid = true;
    return company;
  };
  if (current) {
    current.liveRoles += 1;
    if (hub && !current.hubs.includes(hub.slug)) current.hubs.push(hub.slug);
    current.locationsBlob = appendPlace(current.locationsBlob, input.jobLocation);
    current.remotePolicyBlob = appendPlace(current.remotePolicyBlob, input.jobRemotePolicy);
    return applyPay(current);
  }
  const desc = isBoilerplateDescription(input.description) ? "" : plainCompanyText(input.description || "");
  return applyPay({
    id: input.id,
    name: input.name,
    slug: input.slug,
    logoUrl: input.logoUrl || "",
    website: input.website || "",
    description: desc,
    location: (input.location || "").trim(),
    verified: Boolean(input.verified),
    liveRoles: 1,
    hubs: hub ? [hub.slug] : [],
    remote: false,
    hybrid: false,
    salaryLabel: "",
    salaryHigh: null,
    salaryLow: null,
    locationsBlob: (input.jobLocation || "").trim(),
    remotePolicyBlob: (input.jobRemotePolicy || "").trim(),
  });
}

export type HiringEmployer = {
  name: string;
  slug: string;
  logo: string;
  website: string;
  roles: number;
};

type HiringJob = {
  company?: string | null;
  companySlug?: string | null;
  logo?: string | null;
  companyWebsite?: string | null;
  origin?: string | null;
  planType?: string | null;
  plan?: { type?: string | null; price?: number | null } | null;
  stripePaymentStatus?: string | null;
  applyUrl?: string | null;
};

/** Paid Featured Pro sits above Standard. Both sit above roles added automatically. */
function employerPlacement(job: HiringJob): number {
  const sourced =
    isSourcedJobOrigin(job.origin) ||
    (!job.origin && /greenhouse\.io|ashbyhq\.com|lever\.co|jobs\.smartrecruiters\.com/i.test(job.applyUrl || ""));
  if (sourced) return 0;
  const plan = job.planType || job.plan?.type || "";
  const price = job.plan?.price;
  const paid =
    job.stripePaymentStatus === "paid" ||
    job.stripePaymentStatus === "founding" ||
    (typeof price === "number" && price > 0);
  if (plan === "Elite Managed" && paid) return 3;
  if (plan === "Featured Pro" && paid) return 2;
  if (plan === "Standard" || paid) return 1;
  return 0;
}

function employerLogo(job: HiringJob): string {
  const chosen = chooseDisplayedLogo([job.logo], job.companyWebsite);
  if (!chosen || isDirectoryLogo(chosen)) return "";
  return chosen;
}

/**
 * Most relevant employers for the homepage wall.
 * Featured Pro, then Standard, then automatic listings.
 * More roles win inside a group. A company needs a real logo.
 */
export function topHiringEmployers(jobs: HiringJob[], limit = 20): HiringEmployer[] {
  const map = new Map<string, HiringEmployer & { tier: number; tierRoles: number }>();
  for (const job of jobs) {
    const name = (job.company || "").trim();
    if (!name) continue;
    const slug = ((job.companySlug || "").trim() || createCompanySlug({ name })).trim();
    if (!slug) continue;
    const key = slug.toLowerCase();
    const tier = employerPlacement(job);
    const logo = employerLogo(job);
    const website = officialWebsiteUrl(job.companyWebsite) || "";
    const current = map.get(key);
    if (current) {
      current.roles += 1;
      if (tier > current.tier) {
        current.tier = tier;
        current.tierRoles = 1;
      } else if (tier === current.tier) {
        current.tierRoles += 1;
      }
      if (!current.logo && logo) current.logo = logo;
      if (!current.website && website) current.website = website;
      continue;
    }
    map.set(key, { name, slug, logo, website, roles: 1, tier, tierRoles: 1 });
  }
  const take = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 20;
  return [...map.values()]
    .filter((employer) => employer.logo)
    .sort((a, b) => b.tier - a.tier || b.tierRoles - a.tierRoles || a.name.localeCompare(b.name))
    .slice(0, take)
    .map(({ name, slug, logo, website, roles }) => ({ name, slug, logo, website, roles }));
}

/** Companies with a real logo, the ones with the most live roles first. */
export function employersWithMostRoles(jobs: HiringJob[], limit = 15): HiringEmployer[] {
  const take = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 15;
  return topHiringEmployers(jobs, Number.MAX_SAFE_INTEGER)
    .sort((a, b) => b.roles - a.roles || a.name.localeCompare(b.name))
    .slice(0, take);
}
