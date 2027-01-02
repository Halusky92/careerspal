export type SalaryPeriod = "year" | "month" | "day" | "hour";
export type SalaryConfidence = "high" | "medium" | "low" | "unknown";
export type SalaryDetectedFrom = "ats_structured" | "official_json" | "text_comp_section" | "text_body" | "metadata" | "unknown";

export type ParsedSalary = {
  salary_text_raw: string | null;
  salary_amount_min: number | null;
  salary_amount_max: number | null;
  salary_currency: string | null;
  salary_period: SalaryPeriod | null;
  salary_present: boolean;
  salary_confidence: SalaryConfidence;
  salary_detected_from: SalaryDetectedFrom;
  salary_parse_notes: string[];
};

const MIN_PLAUSIBLE_BY_PERIOD: Record<SalaryPeriod, number> = {
  hour: 10,
  day: 80,
  month: 1500,
  year: 20_000,
};

const MAX_PLAUSIBLE_BY_PERIOD: Record<SalaryPeriod, number> = {
  hour: 500,
  day: 4_000,
  month: 80_000,
  year: 800_000,
};

/** Round only for display. Stored salary amounts stay exact. Annual → nearest thousand; monthly → nearest 100; hour/day → whole units. */
export function roundSalaryAmount(amount: number, period: SalaryPeriod | string | null): number {
  if (!Number.isFinite(amount)) return amount;
  const p = (period || "").toString();
  if (p === "hour" || p === "day") return Math.round(amount);
  if (p === "month") {
    if (Math.abs(amount) < 1000) return Math.round(amount);
    return Math.round(amount / 100) * 100;
  }
  if (Math.abs(amount) < 1000) return Math.round(amount);
  return Math.round(amount / 1000) * 1000;
}

export function withRoundedSalaryAmounts<T extends {
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_period?: SalaryPeriod | string | null;
}>(parsed: T): T {
  const period = (parsed.salary_period ?? null) as SalaryPeriod | null;
  const min = parsed.salary_amount_min;
  const max = parsed.salary_amount_max;
  return {
    ...parsed,
    salary_amount_min: typeof min === "number" ? roundSalaryAmount(min, period) : min ?? null,
    salary_amount_max: typeof max === "number" ? roundSalaryAmount(max, period) : max ?? null,
  };
}

/** 0–0 is not a salary. A real ceiling keeps the band, including CAD 90–120k. */
export function payBoundsAreZero(min?: number | null, max?: number | null): boolean {
  const amounts = [min, max].filter((amount): amount is number => typeof amount === "number" && Number.isFinite(amount));
  return amounts.length > 0 && amounts.every((amount) => amount <= 0);
}

function isImplausibleSalary(period: SalaryPeriod | null, min: number | null, max: number | null): boolean {
  if (!period) return false;
  const floor = MIN_PLAUSIBLE_BY_PERIOD[period];
  const ceil = MAX_PLAUSIBLE_BY_PERIOD[period];
  const lo = typeof min === "number" && Number.isFinite(min) ? min : null;
  const hi = typeof max === "number" && Number.isFinite(max) ? max : null;
  if (lo != null && lo > 0 && lo < floor) return true;
  if (hi != null && hi > 0 && hi < floor) return true;
  if (lo != null && lo > ceil) return true;
  if (hi != null && hi > ceil) return true;
  return false;
}

const CURRENCY_SYMBOL_TO_CODE: Record<string, string> = {
  "$": "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  CA$: "CAD",
  "C$": "CAD",
  A$: "AUD",
  US$: "USD",
};

function collapseThousandGroups(text: string) {
  let next = text;
  let prev = "";
  while (next !== prev) {
    prev = next;
    next = prev.replace(/(\d)[ \u00a0\u202f](\d{3})(?!\d)/g, "$1$2");
  }
  return next;
}

/** Amounts such as 115, 115.5, 115,000, 115k, or 115 k. */
const SALARY_AMOUNT_TOKEN = String.raw`[0-9][0-9,]*(?:\.[0-9]+)?(?:\s*[km])?`;

function compactSalaryAmountToken(value: string) {
  return collapseThousandGroups(value || "")
    .replace(/,/g, "")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

function salaryAmountSuffix(value: string): "k" | "m" | null {
  const compact = compactSalaryAmountToken(value);
  if (compact.endsWith("k")) return "k";
  if (compact.endsWith("m")) return "m";
  return null;
}

function salaryAmountMagnitude(value: string): number | null {
  const compact = compactSalaryAmountToken(value).replace(/[km]$/i, "");
  if (!compact) return null;
  const n = Number(compact);
  return Number.isFinite(n) ? n : null;
}

/**
 * "$115-155k" is one shortened band: both bounds inherit k.
 * A full amount such as 90,000 does not inherit. Hourly 25-35 stays 25-35.
 * Millions inherit only for small magnitudes, matching normalizeNumber.
 */
export function inheritSharedRangeSuffix(lowRaw: string, highRaw: string): { low: string; high: string } {
  if (!highRaw) return { low: lowRaw, high: highRaw };
  const lowSuffix = salaryAmountSuffix(lowRaw);
  const highSuffix = salaryAmountSuffix(highRaw);
  const low = compactSalaryAmountToken(lowRaw);
  const high = compactSalaryAmountToken(highRaw);
  if ((lowSuffix && highSuffix) || (!lowSuffix && !highSuffix)) return { low, high };
  const suffix = lowSuffix || highSuffix;
  if (!suffix) return { low, high };
  const unsuffixed = lowSuffix ? highRaw : lowRaw;
  const magnitude = salaryAmountMagnitude(unsuffixed);
  if (magnitude == null || magnitude >= 1000) return { low, high };
  if (suffix === "m" && magnitude > 20) return { low, high };
  return {
    low: lowSuffix ? low : `${salaryAmountMagnitude(lowRaw)}${suffix}`,
    high: highSuffix ? high : `${salaryAmountMagnitude(highRaw)}${suffix}`,
  };
}

/** "€114.000-€142" is 114000-142000. A short unbound such as 25-35 stays 25-35. */
function inheritSharedThousands(min: number | null, max: number | null): { min: number | null; max: number | null } {
  if (min == null || max == null) return { min, max };
  const minShort = min > 0 && min < 1000;
  const maxShort = max > 0 && max < 1000;
  if (minShort && max >= 10_000) return { min: Math.round(min * 1000), max };
  if (maxShort && min >= 10_000) return { min, max: Math.round(max * 1000) };
  return { min, max };
}

function parseRangeBounds(lowRaw: string, highRaw?: string | null): { min: number | null; max: number | null } {
  const inherited = inheritSharedRangeSuffix(lowRaw, highRaw || "");
  return inheritSharedThousands(
    normalizeNumber(inherited.low),
    highRaw ? normalizeNumber(inherited.high) : null,
  );
}

function normalizeNumber(value: string): number | null {
  const raw = compactSalaryAmountToken(value);
  if (!raw) return null;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    const grouped = Number(raw.replace(/\./g, ""));
    return Number.isFinite(grouped) ? grouped : null;
  }
  const m = raw.match(/^(\d+(?:\.\d+)?|\d+)(k|m)?$/i);
  if (m) {
    const n = Number(m[1]);
    if (!Number.isFinite(n)) return null;
    const suf = (m[2] || "").toLowerCase();
    if (suf === "k") return Math.round(n * 1_000);
    // Treat "m" as millions only for small magnitudes (e.g. 1.2m). "$325M" funding copy is not salary.
    if (suf === "m") {
      if (n > 20) return null;
      return Math.round(n * 1_000_000);
    }
    return Math.round(n);
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : null;
}

const CURRENCY_CODES = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "JPY", "SGD", "HKD", "INR"];
const NAMED_CURRENCY = CURRENCY_CODES.join("|");

/** "239,000 SGD" becomes "SGD 239,000". Amounts that already have $, £, or € are left for the range parser. */
function nameSalaryCurrencies(text: string) {
  return text.replace(
    new RegExp(`(?<![0-9.,$€£¥A-Za-z-])(${SALARY_AMOUNT_TOKEN})\\s*(${NAMED_CURRENCY})\\b`, "gi"),
    (_match, amount: string, code: string) => `${code.toUpperCase()} ${amount}`,
  );
}

function normalizeCurrency(symbolOrCode: string | null): string | null {
  const v = (symbolOrCode || "").trim();
  if (!v) return null;
  const upper = v.toUpperCase();
  if (CURRENCY_SYMBOL_TO_CODE[v]) return CURRENCY_SYMBOL_TO_CODE[v];
  if (CURRENCY_SYMBOL_TO_CODE[upper]) return CURRENCY_SYMBOL_TO_CODE[upper];
  if (CURRENCY_CODES.includes(upper)) return upper;
  return null;
}

/** An explicit code or symbol. A bare $ is dollars. CAD, EUR, and GBP stay when the posting names them. */
function currencyForSalaryMatch(symbol: string, context: string): { currency: string | null; note: string | null } {
  const prefixed = normalizeCurrency(symbol);
  const upperSymbol = symbol.toUpperCase();
  if (upperSymbol === "CA$" || upperSymbol === "C$" || upperSymbol === "A$" || upperSymbol === "US$") {
    return prefixed ? { currency: prefixed, note: null } : { currency: null, note: "currency_unconfirmed" };
  }
  const codes = [
    ...new Set(
      [...context.matchAll(new RegExp(`\\b(${NAMED_CURRENCY})\\b`, "gi"))].map((match) => match[1].toUpperCase()),
    ),
  ];
  if (codes.length > 1) return { currency: null, note: "currency_unconfirmed" };
  if (codes.length === 1) return { currency: codes[0], note: null };
  if (symbol === "$") return { currency: "USD", note: null };
  const fromSymbol = normalizeCurrency(symbol);
  return fromSymbol ? { currency: fromSymbol, note: null } : { currency: null, note: "currency_unconfirmed" };
}

function detectPeriod(text: string): SalaryPeriod | null {
  const t = text.toLowerCase();
  if (/\b(hour|hourly|\/hr|per hour)\b/.test(t)) return "hour";
  if (/\b(day|daily|\/day|per day)\b/.test(t)) return "day";
  if (/\b(month|monthly|\/mo|per month)\b/.test(t)) return "month";
  if (/\b(year|years|yearly|annual|annually|\/yr|per year)\b/.test(t)) return "year";
  return null;
}

function isNonExplicitSalary(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes("competitive salary") ||
    t.includes("competitive compensation") ||
    t.includes("depends on experience") ||
    t.includes("doe") ||
    t.includes("negotiable") ||
    t.includes("market rate")
  );
}

/** "$180,000/year - $270,000/year" is one band. The period word must not split it into two floors. */
export function collapseSplitSalaryRanges(text: string) {
  return (text || "").replace(
    new RegExp(
      `((?:CA\\$|C\\$|A\\$|US\\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£¥]))\\s*(${SALARY_AMOUNT_TOKEN})\\s*(?:\\/\\s*|\\bper\\s+|\\ba\\s+)(year|yr|annum|hour|hr|month|mo|day)\\b\\s*[-–—]\\s*(?:CA\\$|C\\$|A\\$|US\\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£¥])?\\s*(${SALARY_AMOUNT_TOKEN})(?:\\s*(?:\\/\\s*|\\bper\\s+|\\ba\\s+)\\3\\b)?`,
      "gi",
    ),
    (_match, currency, low, period, high) => `${currency}${low}-${currency}${high} per ${period}`,
  );
}

function decodeSalaryEntities(text: string) {
  let next = text || "";
  for (let pass = 0; pass < 2; pass += 1) {
    next = next
      .replace(/&amp;/gi, "&")
      .replace(/&mdash;|&#8212;|&#x2014;/gi, "-")
      .replace(/&ndash;|&#8211;|&#x2013;/gi, "-")
      .replace(/&minus;|&#8722;|&#x2212;/gi, "-");
  }
  return next;
}

function absentOfficialSalary(note: string): ParsedSalary {
  return {
    salary_text_raw: null,
    salary_amount_min: null,
    salary_amount_max: null,
    salary_currency: null,
    salary_period: null,
    salary_present: false,
    salary_confidence: "low",
    salary_detected_from: "text_comp_section",
    salary_parse_notes: [note],
  };
}

function precedingIsNotBase(clean: string, index: number) {
  const before = clean.slice(Math.max(0, index - 64), index).toLowerCase();
  if (!/\b(ote|on-target earnings|on target earnings|up to)\b/.test(before)) return false;
  // "On-target Earnings OR Base Salary range $64,000-$80,000" is still base pay.
  const marker = [...before.matchAll(/\b(?:on-target earnings|on target earnings|ote|up to)\b/g)].at(-1);
  const afterMarker = marker ? before.slice(marker.index || 0) : before;
  if (/\b(base salary|base pay|salary range|pay range)\b/.test(afterMarker)) return false;
  return true;
}

/** "$200-240K OTE" is on-target pay, not a guaranteed base band. */
function followingIsNotBase(clean: string, index: number, matchLen: number) {
  const after = clean.slice(index + matchLen, index + matchLen + 32).toLowerCase();
  return /^\s*(?:\+|plus)?\s*(?:ote|on-target earnings|on target earnings)\b/.test(after);
}

function amountIsNotBase(clean: string, index: number, matchLen: number) {
  return precedingIsNotBase(clean, index) || followingIsNotBase(clean, index, matchLen);
}

const SALARY_LABEL =
  /\b(base salary|base pay|salary range|pay range|pay rate|annual salary|base compensation|compensation range|sales compensation|earning potential|salary|compensation)\b/i;
const STRONG_PERK =
  /\b(stipends?|chip(?:s|ped)? in|spend(?:ing)? on|ai[- ]tools?|education budget|learning budget|development budget|tool(?:ing)? budget|workspace setup|home[- ]office stipend|life insurance|insurance cap|coverage up to|raised|total funding|in funding)\b/i;
const LOCAL_PERK_BEFORE =
  /(?:stipends?|budgets?|bonus(?:es)?|insurance(?:\s+cap)?|life insurance|coverage(?:\s+up to)?|reimburs(?:e|ement)|allowances?|funding|raised|chip(?:s|ped)? in|education budget|learning budget|workspace(?:\s+setup)?|home[- ]office|ai[- ]tools?)\s*(?:of|for|:)?\s*$/i;
const LOCAL_PERK_AFTER =
  /^\s*(?:\+|plus)?\s*(?:per year\s+|a year\s+|annually\s+)?(?:to spend on|stipends?|budgets?|bonus(?:es)?|options?|reimburs(?:e|ement)|allowances?|policy|for (?:the )?(?:best )?(?:ai )?tools?|for (?:your )?(?:home[- ]office |workspace )?setup|insurance|coverage)\b/i;
const PLUS_BONUS_AFTER =
  /^\s*(?:base\s+)?(?:\+|plus|and)\s+(?:\d+%\s+)?(?:a\s+|an\s+)?(?:annual\s+|performance[- ]based\s+|performance\s+)?bonus\b/i;
const WAGE_CONTEXT =
  /\b(base salary|base pay|salary range|pay range|pay rate|annual salary|base compensation|compensation range|sales compensation|earning potential|pay transparency|salary|compensation|wages?|remuneration|base)\b/i;
const EXPLICIT_PAY_PERIOD =
  /(?:\/\s*(?:year|yr|annum|hour|hr|month|mo|day)\b|\b(?:per|a)\s+(?:year|yr|annum|hour|hr|month|mo|day)\b|\b(?:yearly|annually|hourly|monthly)\b)/i;

/**
 * A two-bound range is already a pay band. A single amount needs a nearby wage word
 * or an explicit pay period. Currency alone is not proof of pay.
 * Stored salary strings such as "USD 160000 a year" keep the period marker.
 */
export function amountHasWageContext(clean: string, index: number, matchLen: number, isRange: boolean) {
  if (isRange) return true;
  const nearby = clean.slice(Math.max(0, index - 72), index + matchLen + 72);
  return WAGE_CONTEXT.test(nearby) || EXPLICIT_PAY_PERIOD.test(nearby);
}

/** Tool budgets, stipends, bonuses, insurance caps, and funding totals are not base pay. */
export function amountLooksLikePerk(clean: string, index: number, matchLen: number) {
  const before = clean.slice(Math.max(0, index - 72), index);
  const after = clean.slice(index + matchLen, index + matchLen + 72);
  const salaryImmediate =
    /(?:base salary|base pay|salary range|pay range|pay rate|annual salary|compensation range|sales compensation|earning potential|salary|compensation)[^$€£¥0-9]{0,28}$/i;
  if (salaryImmediate.test(before) || PLUS_BONUS_AFTER.test(after)) return false;
  if (LOCAL_PERK_BEFORE.test(before) || LOCAL_PERK_AFTER.test(after)) return true;
  const nearby = `${before.slice(-48)} ${after.slice(0, 56)}`;
  return STRONG_PERK.test(nearby) && !SALARY_LABEL.test(nearby);
}

function amountNeedles(amount: number) {
  const whole = Math.round(amount);
  const grouped = whole.toLocaleString("en-US");
  const dotted = grouped.replace(/,/g, ".");
  const compact = whole >= 1000 && whole % 1000 === 0 ? `${whole / 1000}k` : "";
  return [...new Set([String(whole), grouped, dotted, compact].filter(Boolean))];
}

function findAmountIndexes(clean: string, amount: number) {
  const hits: number[] = [];
  for (const needle of amountNeedles(amount)) {
    const re = new RegExp(`(?:^|[^0-9])(${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![0-9])`, "gi");
    let match: RegExpExecArray | null;
    while ((match = re.exec(clean))) {
      hits.push((match.index || 0) + match[0].indexOf(match[1]));
    }
  }
  return hits;
}

export const PERK_SALARY_REASON_CODES = [
  "salary_ai_budget",
  "salary_stipend",
  "salary_insurance",
  "salary_education_budget",
  "salary_bonus",
  "salary_funding",
  "salary_perk_not_base",
] as const;

export type PerkSalaryReasonCode = (typeof PERK_SALARY_REASON_CODES)[number];

const PERK_SALARY_REASON_SET = new Set<string>(PERK_SALARY_REASON_CODES);

export function isPerkSalaryReasonCode(code?: string | null): code is PerkSalaryReasonCode {
  return PERK_SALARY_REASON_SET.has(String(code || "").trim());
}

export function candidateNotesArePerkSalaryReject(notes?: string | null) {
  return PERK_SALARY_REASON_CODES.some((code) => String(notes || "").includes(code));
}

const PERK_REASON_PATTERNS: Array<[RegExp, PerkSalaryReasonCode]> = [
  [/\b(ai[- ]tools?|to spend on|spend(?:ing)? on)\b/gi, "salary_ai_budget"],
  [/\b(stipends?|chip(?:s|ped)? in|workspace setup|home[- ]office)\b/gi, "salary_stipend"],
  [/\b(life insurance|insurance cap|coverage up to|insurance)\b/gi, "salary_insurance"],
  [/\b(education budget|learning budget|development budget)\b/gi, "salary_education_budget"],
  [/\bbonus(?:es)?\b/gi, "salary_bonus"],
  [/\b(raised|total funding|in funding|funding)\b/gi, "salary_funding"],
];

/** Match the perk phrase next to the amount, so a posting that also mentions AI tools still classifies a life-insurance figure as insurance. */
export function classifyPerkSalaryReason(text: string, amountIndex?: number): PerkSalaryReasonCode {
  const nearby = text || "";
  if (typeof amountIndex === "number") {
    let best: { dist: number; code: PerkSalaryReasonCode } | null = null;
    for (const [pattern, code] of PERK_REASON_PATTERNS) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(nearby))) {
        const dist = Math.abs((match.index || 0) - amountIndex);
        if (!best || dist < best.dist) best = { dist, code };
      }
    }
    if (best) return best.code;
  }
  const lower = nearby.toLowerCase();
  if (/\b(ai[- ]tools?|to spend on|spend(?:ing)? on)\b/.test(lower)) return "salary_ai_budget";
  if (/\b(stipends?|chip(?:s|ped)? in|workspace setup|home[- ]office)\b/.test(lower)) return "salary_stipend";
  if (/\b(life insurance|insurance cap|coverage up to|insurance)\b/.test(lower)) return "salary_insurance";
  if (/\b(education budget|learning budget|development budget)\b/.test(lower)) return "salary_education_budget";
  if (/\bbonus(?:es)?\b/.test(lower)) return "salary_bonus";
  if (/\b(raised|total funding|in funding|funding)\b/.test(lower)) return "salary_funding";
  return "salary_perk_not_base";
}

function classifyPerkNeighborhoods(description: string, amounts?: number[]): PerkSalaryReasonCode {
  const clean = collapseThousandGroups(decodeSalaryEntities(description));
  const reasons: PerkSalaryReasonCode[] = [];
  const pushIfPerk = (index: number, matchLen: number) => {
    if (!amountLooksLikePerk(clean, index, matchLen)) return;
    const start = Math.max(0, index - 72);
    const nearby = clean.slice(start, index + matchLen + 72);
    reasons.push(classifyPerkSalaryReason(nearby, index - start));
  };
  if (amounts && amounts.length > 0) {
    for (const amount of amounts) {
      for (const index of findAmountIndexes(clean, amount)) {
        const token = clean.slice(index).match(/^[0-9][0-9,.\s]*k?/i);
        pushIfPerk(index, token?.[0].length || 1);
      }
    }
  } else {
    const salaryRe =
      /(?:€|£|¥|\$|EUR|USD|GBP|INR|CAD|AUD|CHF|SGD)\s*[0-9][0-9,]*(?:\.[0-9]+)?k?|[0-9][0-9,]*(?:\.[0-9]+)?k?\s*(?:EUR|USD|GBP|INR|CAD|AUD)/gi;
    let match: RegExpExecArray | null;
    while ((match = salaryRe.exec(clean))) {
      const digitAt = match[0].search(/[0-9]/);
      const index = (match.index || 0) + Math.max(0, digitAt);
      const token = clean.slice(index).match(/^[0-9][0-9,.\s]*k?/i);
      pushIfPerk(index, token?.[0].length || 1);
    }
  }
  return reasons[0] || classifyPerkSalaryReason(description);
}

const TRUSTED_STRUCTURED_SALARY = new Set(["ats_structured", "official_json"]);

/** Trusted ATS or official JSON pay is base salary. Description perk sentences do not override it. */
export function trustedStructuredBaseSalary(args: {
  salary_detected_from?: string | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_present?: boolean | null;
}): boolean {
  if (!TRUSTED_STRUCTURED_SALARY.has(String(args.salary_detected_from || "").trim())) return false;
  if (args.salary_present === false) return false;
  const amounts = [args.salary_amount_min, args.salary_amount_max].filter(
    (amount): amount is number => typeof amount === "number" && Number.isFinite(amount) && amount > 0,
  );
  return amounts.length > 0 && !payBoundsAreZero(args.salary_amount_min, args.salary_amount_max);
}

/**
 * Confirmed perk-only pay. Empty or missing posting text is ambiguous and returns null,
 * so a source outage does not reject the listing.
 * A valid base salary from trusted ATS structured data is not rejected because the
 * description also mentions funding, a stipend, or another benefit amount.
 */
export function perkSalaryRejectReason(args: {
  description?: string | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_text_raw?: string | null;
  salary_detected_from?: string | null;
  salary_present?: boolean | null;
}): PerkSalaryReasonCode | null {
  const description = (args.description || "").trim();
  if (!description) return null;
  if (trustedStructuredBaseSalary(args)) return null;
  const official = chooseOfficialSalary(description);
  if (official.salary_present) return null;
  const amounts = [args.salary_amount_min, args.salary_amount_max].filter(
    (amount): amount is number => typeof amount === "number" && Number.isFinite(amount) && amount > 0,
  );
  if (amounts.length > 0 && storedPayLooksLikePerk(args)) {
    return classifyPerkNeighborhoods(description, amounts);
  }
  const parsed = parseSalaryFromText(description);
  if (
    official.salary_parse_notes.includes("perk_not_base") ||
    parsed.salary_parse_notes.includes("perk_not_base")
  ) {
    return classifyPerkNeighborhoods(description);
  }
  return null;
}

/** Stored pay is a perk when the posting only names that amount as a budget, stipend, bonus, cap, or funding total. */
export function storedPayLooksLikePerk(args: {
  description?: string | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_text_raw?: string | null;
}): boolean {
  const description = (args.description || "").trim();
  if (!description) return false;
  const amounts = [args.salary_amount_min, args.salary_amount_max].filter(
    (amount): amount is number => typeof amount === "number" && Number.isFinite(amount) && amount > 0,
  );
  if (amounts.length === 0) return false;
  const official = chooseOfficialSalary(description);
  if (
    official.salary_present &&
    amounts.every(
      (amount) => amount === official.salary_amount_min || amount === official.salary_amount_max,
    )
  ) {
    return false;
  }
  const clean = collapseThousandGroups(decodeSalaryEntities(description));
  return amounts.every((amount) => {
    const indexes = findAmountIndexes(clean, amount);
    if (indexes.length === 0) return false;
    return indexes.every((index) => {
      const token = clean.slice(index).match(/^[0-9][0-9,.\s]*k?/i);
      return amountLooksLikePerk(clean, index, token?.[0].length || 1);
    });
  });
}

export function parseSalaryFromText(text: string): ParsedSalary {
  const notes: string[] = [];
  const clean = collapseSplitSalaryRanges(collapseThousandGroups(decodeSalaryEntities(text || "")))
    .trim()
    // Normalize common dash variants to hyphen so ranges like "$221,000—$260,000" match reliably.
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-");
  if (!clean) {
    return {
      salary_text_raw: null,
      salary_amount_min: null,
      salary_amount_max: null,
      salary_currency: null,
      salary_period: null,
      salary_present: false,
      salary_confidence: "unknown",
      salary_detected_from: "unknown",
      salary_parse_notes: ["empty_text"],
    };
  }

  const salaryRe =
    new RegExp(
      `(?:^|[\\s(>])\\s*(${NAMED_CURRENCY}|CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*(${SALARY_AMOUNT_TOKEN})\\s*(?:(?:[-–]|to|through)\\s*(?:\\1\\s*)?(${SALARY_AMOUNT_TOKEN}))?`,
      "gi",
    );
  const matches = [...clean.matchAll(salaryRe)];
  if (matches.length === 0) {
    if (isNonExplicitSalary(clean)) {
      return {
        salary_text_raw: clean.slice(0, 240),
        salary_amount_min: null,
        salary_amount_max: null,
        salary_currency: null,
        salary_period: null,
        salary_present: false,
        salary_confidence: "low",
        salary_detected_from: "text_body",
        salary_parse_notes: ["non_explicit_salary_language"],
      };
    }
    return {
      salary_text_raw: null,
      salary_amount_min: null,
      salary_amount_max: null,
      salary_currency: null,
      salary_period: null,
      salary_present: false,
      salary_confidence: "unknown",
      salary_detected_from: "text_body",
      salary_parse_notes: ["no_salary_pattern_match"].concat(notes),
    };
  }

  const parsedMatches = matches.map((m) => {
    const localNotes = [...notes];
    const index = m.index || 0;
    const context = clean.slice(Math.max(0, index - 48), index + m[0].length + 96);
    const currency = currencyBesideAmount(m[1] || "", context);
    if (!currency) localNotes.push("currency_unknown");
    const bounds = parseRangeBounds(m[2], m[3] || "");
    const min = bounds.min;
    const max = bounds.max;
    if (!min) localNotes.push("min_parse_failed");
    if (m[3] && !max) localNotes.push("max_parse_failed");
    const period = periodAroundSalary(context, min, max);
    if (!period) localNotes.push("period_missing");
    const perk = amountLooksLikePerk(clean, index, m[0].length);
    if (perk) localNotes.push("perk_not_base");
    const notBase = amountIsNotBase(clean, index, m[0].length);
    if (notBase) localNotes.push("ote_not_base");
    const isRange = min != null && max != null && max !== min;
    const wageContext = amountHasWageContext(clean, index, m[0].length, isRange);
    if (!wageContext) localNotes.push("wage_context_missing");
    const present = Boolean(currency && period && (min || max));
    const implausible = present && isImplausibleSalary(period, min, max);
    return {
      salary_text_raw: m[0].trim().slice(0, 240),
      salary_amount_min: min,
      salary_amount_max: max,
      salary_currency: currency,
      salary_period: period,
      salary_present: present && !implausible && !perk && !notBase && wageContext,
      salary_confidence: (present && !implausible && !perk && !notBase && wageContext ? "medium" : "low") as SalaryConfidence,
      salary_detected_from: "text_body" as SalaryDetectedFrom,
      salary_parse_notes: localNotes.concat(implausible ? ["implausible_salary_amount"] : []),
    };
  });

  const usable = parsedMatches.filter((item) => item.salary_present);
  usable.sort((a, b) => {
    const rangeA = a.salary_amount_min != null && a.salary_amount_max != null && a.salary_amount_min !== a.salary_amount_max ? 1 : 0;
    const rangeB = b.salary_amount_min != null && b.salary_amount_max != null && b.salary_amount_min !== b.salary_amount_max ? 1 : 0;
    return rangeB - rangeA;
  });
  if (usable[0]) return usable[0];
  if (parsedMatches.some((item) => item.salary_parse_notes.includes("perk_not_base"))) {
    return {
      salary_text_raw: null,
      salary_amount_min: null,
      salary_amount_max: null,
      salary_currency: null,
      salary_period: null,
      salary_present: false,
      salary_confidence: "low",
      salary_detected_from: "text_body",
      salary_parse_notes: ["perk_not_base"],
    };
  }
  return parsedMatches[0];
}

/** "$199,660 - $249,240 CAD" is Canadian dollars. A bare $ stays dollars. */
function currencyBesideAmount(symbol: string, context: string): string | null {
  const named = [...context.toUpperCase().matchAll(/\b(USD|CAD|AUD|GBP|EUR|SGD|NZD|CHF)\b/g)].map((match) => match[1]);
  const unique = [...new Set(named)];
  if (unique.length === 1) return unique[0];
  if (/\bCAN\b/.test(context.toUpperCase()) && (symbol === "$" || unique.includes("CAD"))) return "CAD";
  return normalizeCurrency(symbol);
}

function periodAroundSalary(context: string, min: number | null, max: number | null): SalaryPeriod | null {
  const t = context.toLowerCase();
  const amount = Math.max(min || 0, max || 0);
  if (/\b(hour|hourly|\/hr|per hour)\b/.test(t)) return "hour";
  if (/\b(per day|\/day|daily rate)\b/.test(t)) return "day";
  const explicitYear = /\b(per year|a year|\/yr|yearly|annually|annual)\b/.test(t) || /\byear\b/.test(t);
  const explicitMonth = /\b(per month|a month|\/month|monthly)\b/.test(t) || /\/mo\b/.test(t);
  if (explicitMonth && !explicitYear) return "month";
  if (explicitYear) return "year";
  if (amount >= 20_000) return "year";
  return detectPeriod(t);
}

export function parsedSalaryFromStructured(args: {
  min?: number | null;
  max?: number | null;
  currency?: string | null;
  period?: string | null;
  rawText?: string | null;
}): ParsedSalary {
  const notes: string[] = [];
  const min = typeof args.min === "number" && Number.isFinite(args.min) ? args.min : null;
  const max = typeof args.max === "number" && Number.isFinite(args.max) ? args.max : null;
  const currency = normalizeCurrency(args.currency || null);
  const periodRaw = (args.period || "").toLowerCase();
  const period: SalaryPeriod | null = periodRaw.includes("hour")
    ? "hour"
    : periodRaw.includes("day")
      ? "day"
      : periodRaw.includes("month")
        ? "month"
        : periodRaw.includes("year") || periodRaw.includes("annual")
          ? "year"
          : detectPeriod(args.rawText || "") || "year";
  if (min == null && max == null) {
    return parseSalaryFromText(args.rawText || "");
  }
  if (payBoundsAreZero(min, max)) {
    notes.push("zero_not_pay");
    return {
      salary_text_raw: (args.rawText || "").slice(0, 240) || null,
      salary_amount_min: min,
      salary_amount_max: max,
      salary_currency: currency,
      salary_period: period,
      salary_present: false,
      salary_confidence: "low",
      salary_detected_from: "ats_structured",
      salary_parse_notes: notes,
    };
  }
  if (isImplausibleSalary(period, min, max)) {
    notes.push("implausible_structured_salary");
    return {
      salary_text_raw: (args.rawText || "").slice(0, 240) || null,
      salary_amount_min: min,
      salary_amount_max: max,
      salary_currency: currency,
      salary_period: period,
      salary_present: false,
      salary_confidence: "low",
      salary_detected_from: "ats_structured",
      salary_parse_notes: notes,
    };
  }
  return {
    salary_text_raw: (args.rawText || `${currency || ""} ${min ?? ""}-${max ?? ""} ${period}`).trim().slice(0, 240),
    salary_amount_min: min,
    salary_amount_max: max,
    salary_currency: currency,
    salary_period: period,
    salary_present: true,
    salary_confidence: "high",
    salary_detected_from: "ats_structured" as SalaryDetectedFrom,
    salary_parse_notes: notes,
  };
}

function currencyForPlace(place: string): string | null {
  const text = place.toLowerCase();
  const hits = new Set<string>();
  if (/\bcanada\b|\bcanadian\b/.test(text)) hits.add("CAD");
  if (/\bunited kingdom\b|\bengland\b|\bbritain\b|\blondon\b|(?:^|[^a-z])uk(?:[^a-z]|$)/.test(text)) hits.add("GBP");
  if (/\bunited states\b|\busa\b|\bu\.s\b|(?:^|[^a-z])us(?:[^a-z]|$)/.test(text)) hits.add("USD");
  if (/\bgermany\b|\bfrance\b|\bnetherlands\b|\bireland\b|\beurope\b|\beurozone\b/.test(text)) hits.add("EUR");
  if (/\baustralia\b/.test(text)) hits.add("AUD");
  if (/\bsingapore\b/.test(text)) hits.add("SGD");
  return hits.size === 1 ? [...hits][0] : null;
}

/** A pay range split across a line break, such as "CA$150.5K\\nCA$215K", is one band. */
function joinSplitCurrencyRanges(text: string) {
  return text.replace(
    new RegExp(
      `(CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*(${SALARY_AMOUNT_TOKEN})\\s*(?:\\n{1,2}\\s*-?\\s*|\\s+-\\s+)(?:\\1\\s*)?(${SALARY_AMOUNT_TOKEN})`,
      "gi",
    ),
    (_match, symbol: string, low: string, high: string) => `${symbol}${low}-${symbol}${high}`,
  );
}

function repeatedBand(
  hits: Array<{ countsAsBand: boolean; rawMin: number | null; rawMax: number | null; parsed: ParsedSalary }>,
  ranges: Array<{ countsAsBand: boolean; rawMin: number | null; rawMax: number | null; parsed: ParsedSalary }>,
): ParsedSalary | null {
  const bounds = new Set(ranges.map((hit) => `${hit.rawMin}:${hit.rawMax}`));
  if (bounds.size !== 1 || ranges.length === 0) return null;
  const min = ranges[0].rawMin;
  const max = ranges[0].rawMax;
  if (min == null || max == null) return null;
  const others = hits.filter((hit) => hit.countsAsBand && !(hit.rawMin === min && hit.rawMax === max));
  const currencies = new Set<string>();
  for (const hit of [...ranges, ...others]) {
    if (hit.parsed.salary_currency) currencies.add(hit.parsed.salary_currency);
  }
  if (currencies.size !== 1) return null;
  for (const hit of others) {
    const amount = hit.rawMin ?? hit.rawMax;
    if (amount !== min && amount !== max) return null;
  }
  const sample = ranges.find((hit) => hit.parsed.salary_period) || ranges[0];
  const period = sample.parsed.salary_period || "year";
  const implausible = isImplausibleSalary(period, min, max);
  // A single unique range used to return here with salary_present forced true.
  // That skipped the later base filter and parseSalaryFromText implausible check.
  const present = sample.parsed.salary_present === true && !implausible;
  const notes = present
    ? []
    : [...new Set([...(sample.parsed.salary_parse_notes || []), ...(implausible ? ["implausible_salary_amount"] : [])])];
  return {
    ...sample.parsed,
    salary_currency: present ? [...currencies][0] : sample.parsed.salary_currency,
    salary_amount_min: min,
    salary_amount_max: max,
    salary_period: period,
    salary_present: present,
    salary_confidence: present ? "medium" : "low",
    salary_parse_notes: notes,
  };
}

/** One official base range. Several bands, a missing currency, or an OTE ceiling stay unpublished. */
export function chooseOfficialSalary(text: string, locationHint = ""): ParsedSalary {
  const clean = joinSplitCurrencyRanges(
    nameSalaryCurrencies(
      collapseSplitSalaryRanges(collapseThousandGroups(decodeSalaryEntities(text || "")))
        .trim()
        .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-"),
    ),
  );
  if (!clean) return parseSalaryFromText("");
  const salaryRe = new RegExp(
    `(?:^|[\\s(>])\\s*(${NAMED_CURRENCY}|CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*(${SALARY_AMOUNT_TOKEN})\\s*(?:(?:[-–]|to|through)\\s*(?:(?:\\1|${NAMED_CURRENCY}|CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*)?(${SALARY_AMOUNT_TOKEN}))?`,
    "gi",
  );
  const matches = [...clean.matchAll(salaryRe)];
  const hits = matches.map((match, index) => {
    const start = match.index || 0;
    const next = matches[index + 1]?.index ?? clean.length;
    const context = clean.slice(Math.max(0, start - 64), Math.min(next, start + match[0].length + 64));
    const bounds = parseRangeBounds(match[2], match[3] || "");
    const min = bounds.min;
    const max = bounds.max;
    const symbol = match[1] || "";
    const resolved = currencyForSalaryMatch(symbol, context);
    const currency = resolved.currency;
    const period = periodAroundSalary(context, min, max);
    const present = Boolean(currency && period && (min || max));
    const implausible = present && isImplausibleSalary(period, min, max);
    const notes = [
      resolved.note,
      implausible ? "implausible_salary_amount" : null,
    ].filter((note): note is string => Boolean(note));
    const amount = Math.max(min || 0, max || 0);
    const perk = amountLooksLikePerk(clean, start, match[0].length);
    const isRange = min != null && max != null && max !== min;
    const wageContext = amountHasWageContext(clean, start, match[0].length, isRange);
    const ote = amountIsNotBase(clean, start, match[0].length);
    const countsAsBand =
      !ote &&
      !perk &&
      wageContext &&
      amount > 0 &&
      (isRange ||
        (period ? !isImplausibleSalary(period, min, max) : amount >= MIN_PLAUSIBLE_BY_PERIOD.year));
    return {
      ote,
      perk,
      countsAsBand,
      rawMin: min,
      rawMax: max,
      period,
      parsed: {
        salary_text_raw: match[0].trim().slice(0, 240),
        salary_amount_min: present && !perk && !ote && wageContext ? min : null,
        salary_amount_max: present && !perk && !ote && wageContext ? max : null,
        salary_currency: present && !perk && !ote && wageContext ? currency : null,
        salary_period: present && !perk && !ote && wageContext ? period : null,
        salary_present: present && !implausible && !perk && !ote && wageContext,
        salary_confidence: (present && !implausible && !perk && !ote && wageContext ? "medium" : "low") as SalaryConfidence,
        salary_detected_from: "text_comp_section" as SalaryDetectedFrom,
        salary_parse_notes: perk
          ? [...notes, "perk_not_base"]
          : ote
            ? [...notes, "ote_not_base"]
            : wageContext
              ? notes
              : [...notes, "wage_context_missing"],
      },
    };
  });
  const ranges = hits.filter(
    (hit) => hit.countsAsBand && hit.rawMin != null && hit.rawMax != null && hit.rawMin !== hit.rawMax,
  );
  const repeated = repeatedBand(hits, ranges);
  if (repeated) return repeated;
  const endpoint = new Set<string>();
  for (const hit of ranges) {
    const code = hit.parsed.salary_currency || "";
    endpoint.add(`${code}:${hit.rawMin}`);
    endpoint.add(`${code}:${hit.rawMax}`);
  }
  // The same band written twice, or restated as its own floor or ceiling, is one band.
  const listed = hits.filter((hit) => {
    if (hit.rawMin != null && hit.rawMax != null && hit.rawMin !== hit.rawMax) return true;
    const amount = hit.rawMin ?? hit.rawMax;
    if (amount == null) return true;
    return !endpoint.has(`${hit.parsed.salary_currency || ""}:${amount}`);
  });
  const bandKeys = new Set(
    listed
      .filter((hit) => hit.countsAsBand)
      .map((hit) => `${hit.rawMin ?? ""}:${hit.rawMax ?? ""}`),
  );
  if (bandKeys.size > 1) {
    const wanted = currencyForPlace(locationHint);
    const matched = wanted
      ? listed.filter((hit) => hit.parsed.salary_present && !hit.ote && hit.parsed.salary_currency === wanted)
      : [];
    const matchedKeys = new Set(
      matched.map((hit) => `${hit.parsed.salary_amount_min ?? ""}:${hit.parsed.salary_amount_max ?? ""}`),
    );
    if (wanted && matchedKeys.size === 1) return matched[0].parsed;
    return absentOfficialSalary("multiple_salary_bands");
  }
  const base = listed.filter((hit) => hit.parsed.salary_present && !hit.ote);
  if (base.length === 0) {
    if (listed.some((hit) => hit.ote)) return absentOfficialSalary("ote_not_base");
    if (hits.some((hit) => hit.perk && (hit.rawMin || hit.rawMax))) return absentOfficialSalary("perk_not_base");
    if (listed.some((hit) => hit.parsed.salary_parse_notes.includes("currency_unconfirmed"))) {
      return absentOfficialSalary("currency_unconfirmed");
    }
    if (hits.some((hit) => hit.parsed.salary_parse_notes.includes("wage_context_missing") && (hit.rawMin || hit.rawMax))) {
      return absentOfficialSalary("wage_context_missing");
    }
    return parseSalaryFromText(clean);
  }
  const keys = new Set(
    base.map((hit) => `${hit.parsed.salary_currency}:${hit.parsed.salary_amount_min ?? ""}:${hit.parsed.salary_amount_max ?? ""}`),
  );
  if (keys.size > 1) return absentOfficialSalary("multiple_salary_bands");
  return base[0].parsed;
}

export function detectAndParseSalaryForGreenhouse(descriptionText: string, locationText?: string | null): ParsedSalary {
  return chooseOfficialSalary(descriptionText || "", locationText || "");
}

