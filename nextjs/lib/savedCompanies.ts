import { tierForPublicList } from "./boardAccess";

export const PENDING_COMPANY_SAVE_KEY = "cp_pending_save_company";

/** A free account can follow this many companies. Premium has no cap. */
export const FREE_COMPANY_SAVE_LIMIT = 3;

export function companyFollowPitch(monthly: string, yearly: string): string {
  return `A free account can save 1 to 3 companies and hears about new roles from those companies in the one Tuesday email. Premium follows companies with no cap and gets that news instantly. Instant stops when the membership ends. Premium is ${monthly} a month or ${yearly} a year.`;
}

/** Premium while the membership is active. A lapsed date is a free account, so the cap returns. */
export function companySaveIsPaid(input: {
  role?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
}): boolean {
  return (
    tierForPublicList({
      signedIn: true,
      role: input.role,
      premiumUntil: input.premiumUntil,
      subscriptionStatus: input.subscriptionStatus,
    }) === "paid"
  );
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
  paid?: boolean;
  savedCount?: number;
}):
  | { kind: "sign-in"; href: string; pendingSlug: string }
  | { kind: "upgrade"; href: "/upgrade" }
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
  if (input.saved) return { kind: "persist", method: "DELETE", slug };
  if (input.paid === false && (input.savedCount ?? 0) >= FREE_COMPANY_SAVE_LIMIT) {
    return { kind: "upgrade", href: "/upgrade" };
  }
  return { kind: "persist", method: "POST", slug };
}
