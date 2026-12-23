/** Titles this publish pass must not put on the live board. */
const EXCLUDED_TITLE = [
  /\bsalesforce\s+developer/i,
  /\bsalesforce administrator\s*&\s*developer/i,
  /\bmanufacturing automation engineer\b/i,
  /\baccounting\b/i,
  /\bpayroll\b/i,
  /\bintern(ship)?s?\b/i,
  /\brecruit(er|ing)\b/i,
  /\btalent acquisition\b/i,
  /\bpeople team\b/i,
  /\bpeople operations\b/i,
  /\bpeople and operations\b/i,
  /\bpeople strategy\b/i,
  /\bhr systems\b/i,
  /\bhiring\b/i,
];

export function isExcludedPublishTitle(title?: string | null) {
  const value = (title || "").trim();
  if (!value) return true;
  return EXCLUDED_TITLE.some((pattern) => pattern.test(value));
}
