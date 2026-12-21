import { parsePlaceText } from "../../placeCatalog";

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

function normalizeNumber(value: string): number | null {
  const raw = collapseThousandGroups(value || "")
    .replace(/,/g, "")
    .trim()
    .toLowerCase();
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
    new RegExp(`(?<![0-9,$€£¥A-Za-z-])([0-9][0-9,]*(?:\\.[0-9]+)?[km]?)\\s*(${NAMED_CURRENCY})\\b`, "gi"),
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

/** An explicit code or an unambiguous symbol. A bare $ stays unconfirmed until the location is one country. */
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
  if (symbol !== "$") {
    const fromSymbol = normalizeCurrency(symbol);
    return fromSymbol ? { currency: fromSymbol, note: null } : { currency: null, note: "currency_unconfirmed" };
  }
  return { currency: null, note: "currency_unconfirmed" };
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
    /((?:CA\$|C\$|A\$|US\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£¥]))\s*([0-9][0-9,]*(?:\.[0-9]+)?[km]?)\s*(?:\/\s*|\bper\s+|\ba\s+)(year|yr|annum|hour|hr|month|mo|day)\b\s*[-–—]\s*(?:CA\$|C\$|A\$|US\$|USD|EUR|GBP|CAD|AUD|CHF|[$€£¥])?\s*([0-9][0-9,]*(?:\.[0-9]+)?[km]?)(?:\s*(?:\/\s*|\bper\s+|\ba\s+)\3\b)?/gi,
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
  return /\b(ote|on-target earnings|on target earnings|up to)\b/.test(before);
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
      `(?:^|[\\s(>])\\s*(${NAMED_CURRENCY}|[$€£¥])\\s*([0-9][0-9,]*(?:\\.[0-9]+)?[km]?)\\s*(?:(?:[-–]|to|through)\\s*(?:\\1\\s*)?([0-9][0-9,]*(?:\\.[0-9]+)?[km]?))?`,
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
    const min = normalizeNumber(m[2]);
    const max = normalizeNumber(m[3] || "");
    if (!min) localNotes.push("min_parse_failed");
    if (m[3] && !max) localNotes.push("max_parse_failed");
    const period = periodAroundSalary(context, min, max);
    if (!period) localNotes.push("period_missing");
    const present = Boolean(currency && period && (min || max));
    const implausible = present && isImplausibleSalary(period, min, max);
    return {
      salary_text_raw: m[0].trim().slice(0, 240),
      salary_amount_min: min,
      salary_amount_max: max,
      salary_currency: currency,
      salary_period: period,
      salary_present: present && !implausible,
      salary_confidence: (present && !implausible ? "medium" : "low") as SalaryConfidence,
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
  return usable[0] || parsedMatches[0];
}

/** "$199,660 - $249,240 CAD" is Canadian dollars. A bare $ is not, unless the location is one country. */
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

/** A bare $ is USD or CAD only when the location names that one country. Two countries stay unconfirmed. */
function dollarCurrencyForClearCountry(locationHint: string): "USD" | "CAD" | null {
  const countries = [...new Set(parsePlaceText(locationHint).countries)];
  if (countries.length !== 1) return null;
  if (countries[0] === "United States") return "USD";
  if (countries[0] === "Canada") return "CAD";
  return null;
}

function bareDollarFromLocation(
  listed: Array<{
    ote: boolean;
    countsAsBand: boolean;
    bareDollarUnconfirmed: boolean;
    rawMin: number | null;
    rawMax: number | null;
    period: SalaryPeriod | null;
    parsed: ParsedSalary;
  }>,
  locationHint: string,
): ParsedSalary | null {
  const currency = dollarCurrencyForClearCountry(locationHint);
  if (!currency) return null;
  const bare = listed.filter((hit) => hit.bareDollarUnconfirmed && hit.countsAsBand && !hit.ote);
  const keys = new Set(bare.map((hit) => `${hit.rawMin ?? ""}:${hit.rawMax ?? ""}`));
  if (keys.size !== 1) return null;
  const hit = bare.find((item) => item.rawMin != null && item.rawMax != null && item.rawMin !== item.rawMax) || bare[0];
  if (!hit?.period) return null;
  if (payBoundsAreZero(hit.rawMin, hit.rawMax)) return null;
  if (isImplausibleSalary(hit.period, hit.rawMin, hit.rawMax)) return null;
  return {
    salary_text_raw: hit.parsed.salary_text_raw,
    salary_amount_min: hit.rawMin,
    salary_amount_max: hit.rawMax,
    salary_currency: currency,
    salary_period: hit.period,
    salary_present: true,
    salary_confidence: "medium",
    salary_detected_from: "text_comp_section",
    salary_parse_notes: ["currency_from_location"],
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
    /(CA\$|C\$|A\$|US\$|[$€£¥])\s*([0-9][0-9,]*(?:\.[0-9]+)?[km]?)\s*(?:\n{1,2}\s*-?\s*|\s+-\s+)(?:\1\s*)?([0-9][0-9,]*(?:\.[0-9]+)?[km]?)/gi,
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
  return {
    ...sample.parsed,
    salary_currency: [...currencies][0],
    salary_amount_min: min,
    salary_amount_max: max,
    salary_period: sample.parsed.salary_period || "year",
    salary_present: true,
    salary_confidence: "medium",
    salary_parse_notes: [],
  };
}

/** One official base range. Several bands, an unconfirmed dollar sign, or an OTE ceiling stay unpublished. */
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
    `(?:^|[\\s(>])\\s*(${NAMED_CURRENCY}|CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*([0-9][0-9,]*(?:\\.[0-9]+)?[km]?)\\s*(?:(?:[-–]|to|through)\\s*(?:(?:\\1|${NAMED_CURRENCY}|CA\\$|C\\$|A\\$|US\\$|[$€£¥])\\s*)?([0-9][0-9,]*(?:\\.[0-9]+)?[km]?))?`,
    "gi",
  );
  const matches = [...clean.matchAll(salaryRe)];
  const hits = matches.map((match, index) => {
    const start = match.index || 0;
    const next = matches[index + 1]?.index ?? clean.length;
    const context = clean.slice(Math.max(0, start - 64), Math.min(next, start + match[0].length + 64));
    const min = normalizeNumber(match[2]);
    const max = normalizeNumber(match[3] || "");
    const symbol = match[1] || "";
    const resolved = currencyForSalaryMatch(symbol, context);
    const currency = resolved.currency;
    const period = periodAroundSalary(context, min, max);
    const codeInContext = new RegExp(`\\b(?:${NAMED_CURRENCY})\\b`, "i").test(context);
    const present = Boolean(currency && period && (min || max));
    const implausible = present && isImplausibleSalary(period, min, max);
    const notes = [
      resolved.note,
      implausible ? "implausible_salary_amount" : null,
    ].filter((note): note is string => Boolean(note));
    const amount = Math.max(min || 0, max || 0);
    const countsAsBand =
      !precedingIsNotBase(clean, start) &&
      amount > 0 &&
      ((max != null && max !== min) ||
        (period ? !isImplausibleSalary(period, min, max) : amount >= MIN_PLAUSIBLE_BY_PERIOD.year));
    return {
      ote: precedingIsNotBase(clean, start),
      countsAsBand,
      bareDollarUnconfirmed: symbol === "$" && resolved.note === "currency_unconfirmed" && !codeInContext,
      rawMin: min,
      rawMax: max,
      period,
      parsed: {
        salary_text_raw: match[0].trim().slice(0, 240),
        salary_amount_min: present ? min : null,
        salary_amount_max: present ? max : null,
        salary_currency: present ? currency : null,
        salary_period: present ? period : null,
        salary_present: present && !implausible,
        salary_confidence: (present && !implausible ? "medium" : "low") as SalaryConfidence,
        salary_detected_from: "text_comp_section" as SalaryDetectedFrom,
        salary_parse_notes: notes,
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
    const located = bareDollarFromLocation(listed, locationHint);
    if (located) return located;
    if (listed.some((hit) => hit.ote)) return absentOfficialSalary("ote_not_base");
    if (listed.some((hit) => hit.parsed.salary_parse_notes.includes("currency_unconfirmed"))) {
      return absentOfficialSalary("currency_unconfirmed");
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

