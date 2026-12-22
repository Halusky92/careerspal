/**
 * Broad GTM and Program Manager titles stay inside the Operations niche.
 * A GTM page lists a title only when it also names an Operations-family token.
 * A Program Manager page lists a title only when it also names operations work.
 */

const GTM_FAMILY = /\b(gtm|go-to-market|go to market)\b/i;
const GTM_OPERATIONS_TOKEN =
  /\b(operations|ops|revops|revenue|systems|strategy|program manager|chief of staff|deal desk|automation|engineers?|associate)\b/i;
const SOFTWARE_ENGINEERING_TITLE = /\b(full[-\s]?stack(?:\s+engineer)?|software engineers?)\b/i;

const PROGRAM_MANAGER = /\bprogram manager\b/i;
const PROGRAM_MANAGER_OPERATIONS =
  /\b(operations|ops|revops|revenue|gtm|go-to-market|strategy|product operations|business systems|deal desk|chief of staff)\b/i;
const OFF_NICHE_OPERATIONS = /\b(carrier|network|clinical|people|talent|recruiting)\s+operations\b/i;
const TECHNICAL_PROGRAM_MANAGER = /\btechnical program manager\b/i;
const TECHNICAL_PROGRAM_OPERATIONS = /\b(operations|ops|revops|strategy|product operations)\b/i;

export function gtmFamilyTitleMatches(title?: string | null): boolean {
  const text = (title || "").trim();
  if (!text) return false;
  if (SOFTWARE_ENGINEERING_TITLE.test(text)) return false;
  if (TECHNICAL_PROGRAM_MANAGER.test(text) && !TECHNICAL_PROGRAM_OPERATIONS.test(text)) return false;
  return GTM_FAMILY.test(text) && GTM_OPERATIONS_TOKEN.test(text);
}

export function gtmSystemsTitleMatches(title?: string | null): boolean {
  const text = (title || "").trim();
  if (!text) return false;
  if (SOFTWARE_ENGINEERING_TITLE.test(text)) return false;
  return /\bgtm systems\b/i.test(text);
}

export function gtmProgramManagerTitleMatches(title?: string | null): boolean {
  const text = (title || "").trim();
  if (!operationsProgramManagerTitleMatches(text)) return false;
  return /\b(?:gtm|go-to-market)\b/i.test(text);
}

export function operationsProgramManagerTitleMatches(title?: string | null): boolean {
  const text = (title || "").trim();
  if (!text || !PROGRAM_MANAGER.test(text)) return false;
  if (OFF_NICHE_OPERATIONS.test(text)) return false;
  if (TECHNICAL_PROGRAM_MANAGER.test(text) && !TECHNICAL_PROGRAM_OPERATIONS.test(text)) return false;
  return PROGRAM_MANAGER_OPERATIONS.test(text);
}

export function titleMatchesPage(
  page: { titlePattern?: RegExp; titleMatch?: (title: string) => boolean },
  title?: string | null,
): boolean {
  const text = title || "";
  if (page.titleMatch) return page.titleMatch(text);
  if (page.titlePattern) return page.titlePattern.test(text);
  return true;
}
