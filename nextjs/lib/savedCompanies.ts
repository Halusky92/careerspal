export const PENDING_COMPANY_SAVE_KEY = "cp_pending_save_company";
export const LOCAL_SAVED_COMPANIES_KEY = "cp_saved_companies_local";
/** A free account follows 1 to 3 companies. The next one opens Premium. */
export const FREE_SAVED_COMPANIES = 3;

export type LocalSavedCompany = { slug: string; name: string };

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

export function normalizeCompanySlug(value: string): string {
  return value.trim().toLowerCase();
}

export function isCompanySlug(value: string): boolean {
  const slug = normalizeCompanySlug(value);
  return slug.length > 0 && slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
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
