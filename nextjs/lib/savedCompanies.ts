export const PENDING_COMPANY_SAVE_KEY = "cp_pending_save_company";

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
