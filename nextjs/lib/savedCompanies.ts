import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "./boardAccess";

export const PENDING_COMPANY_SAVE_KEY = "cp_pending_save_company";
export const LOCAL_SAVED_COMPANIES_KEY = "cp_saved_companies_local";
/** A free account follows 1 to 3 companies. The next one opens Premium. */
export const FREE_SAVED_COMPANIES = 3;

export type LocalSavedCompany = { slug: string; name: string };
export type SavedCompanySource = "account" | "device";

export function companyFollowAllowed(input: { premium: boolean; savedCount: number; alreadySaved: boolean }): boolean {
  if (input.alreadySaved || input.premium) return true;
  return input.savedCount < FREE_SAVED_COMPANIES;
}

export function readLocalSavedCompanies(): LocalSavedCompany[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(LOCAL_SAVED_COMPANIES_KEY) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    const rows: LocalSavedCompany[] = [];
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const slug = normalizeCompanySlug(String((item as { slug?: string }).slug || ""));
      if (!isCompanySlug(slug)) continue;
      rows.push({ slug, name: String((item as { name?: string }).name || "").trim() });
    }
    return rows;
  } catch {
    return [];
  }
}

export function writeLocalSavedCompanies(rows: LocalSavedCompany[]) {
  if (typeof window === "undefined") return;
  try {
    const seen = new Set<string>();
    const next = rows.filter((row) => {
      if (!isCompanySlug(row.slug) || seen.has(row.slug)) return false;
      seen.add(row.slug);
      return true;
    });
    window.localStorage.setItem(LOCAL_SAVED_COMPANIES_KEY, JSON.stringify(next));
  } catch {
    // Storage can be blocked. The heart still stays filled for this view.
  }
}

/** The heart and the alerts list share this read. A missing table uses the device set the heart writes. */
export function savedCompaniesFromAccount(
  body: { savedCompanies?: { slug?: string; name?: string }[]; storage?: string } | null | undefined,
  readDevice: () => LocalSavedCompany[] = readLocalSavedCompanies,
): { companies: LocalSavedCompany[]; source: SavedCompanySource } {
  if (!body || body.storage === "missing") {
    return { companies: readDevice(), source: "device" };
  }
  const companies: LocalSavedCompany[] = [];
  const seen = new Set<string>();
  for (const row of body.savedCompanies || []) {
    const slug = normalizeCompanySlug(String(row?.slug || ""));
    if (!isCompanySlug(slug) || seen.has(slug)) continue;
    seen.add(slug);
    companies.push({ slug, name: String(row?.name || "").trim() });
  }
  return { companies, source: "account" };
}

export function nextSavedCompanies(rows: LocalSavedCompany[], slug: string, name: string | undefined, on: boolean): LocalSavedCompany[] {
  const normalized = normalizeCompanySlug(slug);
  if (!isCompanySlug(normalized)) return rows;
  const previous = rows.find((row) => row.slug === normalized);
  const rest = rows.filter((row) => row.slug !== normalized);
  if (!on) return rest;
  return [{ slug: normalized, name: (name || "").trim() || previous?.name || "" }, ...rest];
}

/** The line that matches this account. Premium does not lead with the upgrade prices. */
export function companyAlertAccountLine(premium: boolean): string {
  if (premium) {
    return "This account follows with no cap and sends an instant alert when one of these companies adds a role. Those alerts stop when the membership ends.";
  }
  return `A free account follows 1 to 3 companies and gets one email a week, on Tuesday. Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year, follows with no cap, and sends an instant alert when one of these companies adds a role. Those alerts stop when the membership ends.`;
}

/** The highlighted line on the companies alert sheet. */
export function companyFollowPitch(): string {
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);
  return `A free account can save 1 to 3 companies and hears about new roles from those companies in the one Tuesday email. Premium follows companies with no cap and gets that news instantly. Instant stops when the membership ends. Premium is ${monthly} a month or ${yearly} a year.`;
}

export function normalizeCompanySlug(value: string): string {
  return value.trim().toLowerCase();
}

export function isCompanySlug(value: string): boolean {
  const slug = normalizeCompanySlug(value);
  return slug.length > 0 && slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/** Guest company picks travel on the alerts URL so signup can return to the same set. */
export function parseAlertCompanySlugs(raw: string | null | undefined): string[] {
  const slugs: string[] = [];
  const seen = new Set<string>();
  for (const part of String(raw || "").split(",")) {
    const slug = normalizeCompanySlug(part);
    if (!isCompanySlug(slug) || seen.has(slug)) continue;
    seen.add(slug);
    slugs.push(slug);
    if (slugs.length >= FREE_SAVED_COMPANIES) break;
  }
  return slugs;
}

export function serializeAlertCompanySlugs(slugs: string[]): string {
  return parseAlertCompanySlugs(slugs.join(",")).join(",");
}

export function companiesFromAlertPicks(
  slugs: string[],
  catalog: { slug: string; name: string }[] = [],
  existing: LocalSavedCompany[] = [],
): LocalSavedCompany[] {
  return parseAlertCompanySlugs(slugs.join(",")).map((slug) => {
    const named = catalog.find((row) => normalizeCompanySlug(row.slug) === slug)?.name?.trim();
    const previous = existing.find((row) => row.slug === slug)?.name?.trim();
    return { slug, name: named || previous || "" };
  });
}

/** A guest is sent to sign in. A signed-in save only records the company. It does not send email. */
export function companySaveIntent(input: {
  signedIn: boolean;
  slug: string;
  saved: boolean;
  returnTo: string;
}):
  | { kind: "sign-in"; href: string; pendingSlug: string }
  | { kind: "persist"; method: "POST" | "DELETE"; slug: string }
  | { kind: "ignore" } {
  const slug = normalizeCompanySlug(input.slug);
  if (!isCompanySlug(slug)) return { kind: "ignore" };
  const returnTo = input.returnTo.startsWith("/") && !input.returnTo.startsWith("//") ? input.returnTo : "/companies";
  if (!input.signedIn) {
    return {
      kind: "sign-in",
      href: `/auth?from=${encodeURIComponent(returnTo)}`,
      pendingSlug: slug,
    };
  }
  return { kind: "persist", method: input.saved ? "DELETE" : "POST", slug };
}
