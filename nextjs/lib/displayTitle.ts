/**
 * Visitor-facing title. The stored title and the role URL stay as the employer wrote them.
 * This only fixes spacing and capitalization that do not change the role.
 */

const TOKEN_CASE: Record<string, string> = {
  revops: "RevOps",
  bizops: "BizOps",
  gtm: "GTM",
  vp: "VP",
  svp: "SVP",
  evp: "EVP",
  ceo: "CEO",
  coo: "COO",
  cfo: "CFO",
  cro: "CRO",
  us: "US",
  uk: "UK",
  usa: "USA",
  eu: "EU",
  emea: "EMEA",
  apac: "APAC",
  latam: "LATAM",
  crm: "CRM",
  api: "API",
  saas: "SaaS",
  b2b: "B2B",
  b2c: "B2C",
  ic: "IC",
  "r&d": "R&D",
  ai: "AI",
  ml: "ML",
  bi: "BI",
  "fp&a": "FP&A",
  okr: "OKR",
  okrs: "OKRs",
  sql: "SQL",
};

const SMALL = new Set(["and", "or", "of", "the", "a", "an", "to", "for", "in", "on", "at", "vs", "per"]);

const fixToken = (token: string, index: number): string => {
  if (token.includes("-")) {
    const parts = token.split("-");
    if (parts.length > 1) {
      const fixed = parts.map((part, partIndex) => fixToken(part, index + partIndex));
      const separator = parts.slice(1).every((part) => /^[A-Z]/.test(part)) ? " - " : "-";
      return fixed.join(separator);
    }
  }
  const match = token.match(/^([^A-Za-z0-9&]*)([A-Za-z0-9&]+)([^A-Za-z0-9&]*)$/);
  if (!match) return token;
  const [, lead, core, tail] = match;
  const lower = core.toLowerCase();
  const known = TOKEN_CASE[lower];
  if (known) return `${lead}${known}${tail}`;
  if (SMALL.has(lower) && index > 0) return `${lead}${lower}${tail}`;
  if (/[a-z]/.test(core) && /[A-Z]/.test(core)) return token;
  if (core === core.toLowerCase() || (core === core.toUpperCase() && core.length > 3)) {
    return `${lead}${core.charAt(0).toUpperCase()}${core.slice(1).toLowerCase()}${tail}`;
  }
  return token;
};

export function displayJobTitle(title?: string | null): string {
  const raw = (title || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const spaced = raw
    .replace(/([^\s])-(?=\s)/g, "$1 -")
    .replace(/(?<=\s)-(?=[^\s])/g, "- ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return spaced.split(" ").map(fixToken).join(" ");
}
