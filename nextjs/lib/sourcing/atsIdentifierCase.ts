/**
 * Board identifier case rules for the ATS providers CareersPal sources.
 *
 * Official docs name the slug/token/identifier and rarely say whether lookup
 * ignores case. Live public board APIs on 2 Jan 2027 decide the lookup rule:
 * a mixed-case slug that returns the same jobs is case-insensitive; a 404 is
 * case-sensitive.
 */

export const ATS_IDENTIFIER_CASE = {
  greenhouse: {
    caseSensitive: false,
    officialRule:
      "Greenhouse calls this the job board token, the customizable end of boards.greenhouse.io/{token}. Official docs do not state case folding.",
    liveEvidence:
      "boards-api.greenhouse.io/v1/boards/stripe, Stripe, and STRIPE all returned HTTP 200 with the same 716 job ids. Board metadata name was Stripe for both stripe and Stripe.",
  },
  ashby: {
    caseSensitive: false,
    officialRule:
      "Ashby calls this the job board slug in jobs.ashbyhq.com/{slug}. Official docs say the slug must not contain spaces and recommend hyphens. They do not state case folding.",
    liveEvidence:
      "api.ashbyhq.com posting-api job-board for carian/CARIAN (28), linear/Linear (31), and persona/Persona (9) returned HTTP 200 with the same job ids.",
  },
  lever: {
    caseSensitive: true,
    officialRule:
      "Lever namespaces postings under a site name, usually the company name with no spaces. Official Postings API docs mark location, team, and tag filters as case-sensitive. They do not state site-name case folding.",
    liveEvidence:
      "api.lever.co/v0/postings/palantir returned HTTP 200 with 315 jobs. Palantir and PALANTIR returned HTTP 404 Document not found. leverdemo returned 200; Leverdemo returned 404.",
  },
  workable: {
    caseSensitive: true,
    officialRule:
      "Workable identifies the account by subdomain. Official help says subdomain characters must be lowercase with no spaces.",
    liveEvidence:
      "apply.workable.com widget accounts/huggingface returned HTTP 200. HuggingFace and HUGGINGFACE returned HTTP 404.",
  },
  smartrecruiters: {
    caseSensitive: false,
    officialRule:
      "SmartRecruiters calls this the company identifier as it appears at the end of the default career site. Official docs do not state case folding. Identifiers are often capitalized, for example BoschGroup.",
    liveEvidence:
      "api.smartrecruiters.com/v1/companies/{id}/postings for assent/Assent/ASSENT returned HTTP 200 with the same 17 jobs and canonical identifier Assent. BoschGroup and boschgroup returned the same 3907 jobs.",
  },
} as const;

export type AtsIdentifierProvider = keyof typeof ATS_IDENTIFIER_CASE;

export function atsIdentifierIsCaseSensitive(ats?: string | null) {
  const key = (ats || "").trim().toLowerCase();
  if (key in ATS_IDENTIFIER_CASE) {
    return ATS_IDENTIFIER_CASE[key as AtsIdentifierProvider].caseSensitive;
  }
  return true;
}

export function atsIdentifierAllowsCaseInsensitiveMatch(ats?: string | null) {
  return !atsIdentifierIsCaseSensitive(ats);
}

export function atsIdentifiersMatch(ats: string | null | undefined, left?: string | null, right?: string | null) {
  const a = (left || "").trim();
  const b = (right || "").trim();
  if (!a || !b) return false;
  if (atsIdentifierAllowsCaseInsensitiveMatch(ats)) return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

export function escapeIlikeExact(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export type ExistingSourceRow = {
  id?: string | null;
  enabled?: boolean | null;
  ats_identifier?: string | null;
};

/** Prefer an enabled twin, then an exact identifier, then the first remaining row. */
export function pickExistingSourceRow<T extends ExistingSourceRow>(rows: readonly T[], requestedSlug: string): T | null {
  if (rows.length === 0) return null;
  const enabled = rows.filter((row) => row.enabled === true);
  const pool = enabled.length > 0 ? enabled : [...rows];
  return pool.find((row) => row.ats_identifier === requestedSlug) || pool[0] || null;
}
