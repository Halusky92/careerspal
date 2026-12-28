import {
  chooseOfficialSalary,
  detectAndParseSalaryForGreenhouse,
  parseSalaryFromText,
  payBoundsAreZero,
  roundSalaryAmount,
  type ParsedSalary,
  type SalaryPeriod,
} from "./sourcing/normalization/salary";
import { geographyLabel } from "./workMode";

const PERIOD_LABEL: Record<SalaryPeriod, string> = {
  year: "year",
  month: "month",
  day: "day",
  hour: "hour",
};

const CURRENCY_SYMBOL: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CAD: "CA$",
  AUD: "A$",
  CHF: "CHF ",
};

function formatAmount(n: number, currency: string, period: SalaryPeriod | null): string {
  const rounded = roundSalaryAmount(n, period);
  const symbol = CURRENCY_SYMBOL[currency] || `${currency} `;
  const compact =
    rounded >= 10_000 ? `${Math.round(rounded / 1000)}k` : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(rounded);
  if (symbol.endsWith(" ")) return `${symbol}${compact}`;
  return `${symbol}${compact}`;
}

function formatParsed(parsed: ParsedSalary): string | null {
  const currency = (parsed.salary_currency || "").toUpperCase();
  const min = parsed.salary_amount_min;
  const max = parsed.salary_amount_max;
  if (!currency || (min == null && max == null) || payBoundsAreZero(min, max)) return null;
  const period = parsed.salary_period ? PERIOD_LABEL[parsed.salary_period] : "year";
  const periodKey = (parsed.salary_period || "year") as SalaryPeriod;
  const lo = min ?? max;
  const hi = max ?? min;
  if (lo == null || hi == null) return null;
  const amount = formatAmount(lo, currency, periodKey);
  const suffix = period === "year" ? " a year" : ` / ${period}`;
  if (lo === hi) return `From ${amount}${suffix}`;
  return `${amount}–${formatAmount(hi, currency, periodKey)}${suffix}`;
}

function formatRegionalSalary(text: string): string | null {
  if (!/;/.test(text) || !/:/.test(text)) return null;
  const parts = text.split(/\s*;\s*/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const shown = parts.map((part) => {
    const parsed = parseSalaryFromText(part);
    const formatted = formatParsed(parsed);
    const label = part.split(":")[0]?.trim();
    if (!formatted || !label || label === part) return null;
    return `${label}: ${formatted.replace(/ a year$/, "")}`;
  });
  if (shown.some((part) => !part)) return null;
  return `${shown.join("; ")} a year`;
}

function tidyUnparsedSalary(text: string): string {
  return text.replace(/(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g, (raw) => {
    const n = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(n)) return raw;
    const rounded = n >= 1000 ? Math.round(n / 1000) * 1000 : Math.round(n);
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(rounded);
  });
}

function hasRange(parsed: ParsedSalary) {
  return (
    parsed.salary_amount_min != null &&
    parsed.salary_amount_max != null &&
    parsed.salary_amount_min !== parsed.salary_amount_max
  );
}

function displayFrom(parsed: ParsedSalary, fallback: string) {
  if (payBoundsAreZero(parsed.salary_amount_min, parsed.salary_amount_max)) return "Salary listed";
  const formatted = formatParsed(parsed);
  if (formatted) return /\bOTE\b/i.test(fallback) && !/\bOTE\b/i.test(formatted) ? `${formatted} OTE` : formatted;
  if (!fallback) return "Salary listed";
  return tidyUnparsedSalary(
    fallback
      .replace(/\s*-\s*/g, "–")
      .replace(/\bUSD\b/gi, "$")
      .replace(/\bEUR\b/gi, "€")
      .replace(/\bGBP\b/gi, "£")
      .replace(/\bJPY\b/gi, "¥")
      .replace(/\bCAD\b/gi, "CA$")
      .replace(/\.00\b/g, "")
      .replace(/\ba year\b/i, "/ year")
      .replace(/\bper year\b/i, "/ year")
      .replace(/\bper month\b/i, "/ month"),
  ).trim();
}

const OTHER_CURRENCY = /\b(?:CAD|AUD|EUR|GBP|NZD|CHF|SGD|HKD|INR|JPY|SEK|NOK|DKK|PLN|CZK)\b|CA\$|A\$|€|£/i;

/** The stored text is only a zero, such as "EUR 0 a year". A real band is not. */
export function postedPayIsZero(value?: string | null): boolean {
  const text = (value || "").trim();
  if (!text) return false;
  const parsed = parseSalaryFromText(text);
  return payBoundsAreZero(parsed.salary_amount_min, parsed.salary_amount_max);
}

/** Public boards hide a listing whose only pay figure is zero. Numeric columns alone do not override a real salary string. */
export function listingPayIsZero(job: {
  salary?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
}): boolean {
  const text = (job.salary || "").trim();
  if (text) return postedPayIsZero(text);
  return payBoundsAreZero(job.salaryMin, job.salaryMax);
}

export function formatSalaryDisplay(raw?: string | null, extraText?: string | null, place?: string | null): string {
  const text = (raw || "").replace(/\s+/g, " ").trim();
  const extra = (extraText || "").trim();
  const regional = formatRegionalSalary(text);
  if (regional) return regional;
  const fromStored = text ? parseSalaryFromText(text) : parseSalaryFromText("");
  const official = extra ? detectAndParseSalaryForGreenhouse(extra, place) : null;
  if (official?.salary_parse_notes.includes("multiple_salary_bands") && OTHER_CURRENCY.test(extra)) {
    return "Salary listed";
  }
  if (official?.salary_present && official.salary_currency && official.salary_currency !== "USD") {
    return displayFrom(official, extra);
  }
  if (hasRange(fromStored)) return displayFrom(fromStored, text);
  if (extra && official && !official.salary_parse_notes.includes("multiple_salary_bands")) {
    if (official.salary_present && hasRange(official)) return displayFrom(official, extra);
    const fromFull = parseSalaryFromText(extra);
    if (hasRange(fromFull)) return displayFrom(fromFull, extra);
  }
  if (text) return displayFrom(fromStored, text);
  return "Salary listed";
}

/** Hours the posting itself states. A missing statement stays unset. */
export function hoursPerWeekFromText(value?: string | null): number | null {
  const match = (value || "").match(/\b(\d{1,2})\s*(?:hours|hrs)\s*(?:a|per|\/)\s*week\b/i);
  if (!match) return null;
  const hours = Number(match[1]);
  if (!Number.isFinite(hours) || hours < 1 || hours > 60) return null;
  return hours;
}

/**
 * Cards, company profiles, and the job page share this text.
 * A stored floor that is only one end of the posting's band is replaced by that band.
 */
function amountToken(raw: string): number | null {
  const n = Number(raw.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 1000 ? n : null;
}

/** Keep base pay and OTE as separate bands when the posting states both. */
export function baseAndOteSalaryText(description: string, stored = "", salaryCurrency?: string | null): string | null {
  const text = (description || "").replace(/\s+/g, " ");
  if (!/\bOTE\b|\bon-target earnings\b/i.test(text) || !/\bbase salary\b/i.test(text)) return null;
  const base = text.match(
    /\bbase salary\b[^.]{0,80}?([0-9][0-9,]{3,})\s*(?:[-–]|to)\s*([0-9][0-9,]{3,})/i,
  );
  const ote = text.match(
    /\b(?:OTE|on-target earnings)\b[^.]{0,80}?([0-9][0-9,]{3,})\s*(?:[-–]|to)\s*([0-9][0-9,]{3,})/i,
  );
  if (!base || !ote) return null;
  const baseMin = amountToken(base[1]);
  const baseMax = amountToken(base[2]);
  const oteMin = amountToken(ote[1]);
  const oteMax = amountToken(ote[2]);
  if (baseMin == null || baseMax == null || oteMin == null || oteMax == null) return null;
  if (baseMin === oteMin && baseMax === oteMax) return null;
  const storedParsed = stored ? parseSalaryFromText(stored) : null;
  const named = text.match(/\b(USD|CAD|GBP|EUR)\b/);
  const currency = (salaryCurrency || storedParsed?.salary_currency || named?.[1] || "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  return `Base: ${currency} ${baseMin}–${baseMax}; OTE: ${currency} ${oteMin}–${oteMax} a year`;
}

export function listingSalaryText(job: {
  salary?: string | null;
  salaryCurrency?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
}): string {
  const stored = (job.salary || "").trim();
  const description = (job.description || "").trim();
  if (/;/.test(stored) && /:/.test(stored)) return stored;
  const split = baseAndOteSalaryText(description, stored, job.salaryCurrency);
  if (split) return split;
  if (!description) return stored;
  const official = chooseOfficialSalary(description, salaryPlaceHint(job));
  if (!official.salary_present || official.salary_amount_min == null || !official.salary_currency) return stored;
  const next = salaryTextForSourced({
    raw: official.salary_text_raw,
    currency: official.salary_currency,
    min: official.salary_amount_min,
    max: official.salary_amount_max,
    period: official.salary_period,
  });
  if (!stored) return next;
  const storedParsed = parseSalaryFromText(stored);
  if (storedParsed.salary_currency && storedParsed.salary_currency !== official.salary_currency) return next;
  const storedRange =
    storedParsed.salary_amount_min != null &&
    storedParsed.salary_amount_max != null &&
    storedParsed.salary_amount_min !== storedParsed.salary_amount_max;
  const kept = storedRange ? stored : next;
  if (/\bOTE\b/i.test(stored) && !/\bOTE\b/i.test(kept)) return `${kept} OTE`;
  return kept;
}

/** The employer's band stays intact. Part-time pay is labeled as that full-time equivalent. */
export function annotatePartTimePay(
  display: string,
  job: { title?: string | null; type?: string | null; description?: string | null; hoursPerWeek?: number | null },
): string {
  if (!display || display === "Salary listed" || /full-time equivalent/i.test(display)) return display;
  const source = `${job.title || ""}\n${job.type || ""}\n${job.description || ""}`;
  const hours = job.hoursPerWeek ?? hoursPerWeekFromText(source);
  const partTime = /\bpart[-\s]?time\b/i.test(source) || (hours != null && hours < 32);
  if (!partTime) return display;
  const hoursLabel = hours != null ? ` (${hours} hours a week)` : "";
  return `${display}, full-time equivalent, prorated for part-time${hoursLabel}`;
}

/** The same place the card and the detail use, so the pay band follows that place. */
export function salaryPlaceHint(job: {
  location?: string | null;
  remotePolicy?: string | null;
  description?: string | null;
}) {
  const place = geographyLabel(job);
  return [job.location, job.remotePolicy, place && place !== "Not specified" ? place : ""]
    .filter(Boolean)
    .join(" ");
}

export function formatJobSalary(job: {
  salary?: string | null;
  salaryCurrency?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  title?: string | null;
  type?: string | null;
  hoursPerWeek?: number | null;
}) {
  const text = listingSalaryText(job);
  return annotatePartTimePay(formatSalaryDisplay(text, job.description, salaryPlaceHint(job)), job);
}

export type JobSalaryBand = { location: string | null; pay: string };

const DISPLAY_PERIOD_TAIL = /(\s+(?:a year|\/\s*(?:year|month|day|hour))(?:\s+OTE)?|\s+OTE|, full-time equivalent.*)$/i;

/** Split a formatted multi-location salary into labeled bands. Values stay as already displayed. */
export function splitDisplayedSalaryBands(display: string): JobSalaryBand[] {
  const text = (display || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  if (!/;/.test(text) || !/:/.test(text)) return [{ location: null, pay: text }];
  const tailMatch = text.match(DISPLAY_PERIOD_TAIL);
  const tail = tailMatch ? tailMatch[0] : "";
  const body = tail ? text.slice(0, text.length - tail.length).trim() : text;
  const parts = body.split(/\s*;\s*/).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return [{ location: null, pay: text }];
  const bands: JobSalaryBand[] = [];
  for (const part of parts) {
    const splitAt = part.indexOf(":");
    if (splitAt <= 0) return [{ location: null, pay: text }];
    const location = part.slice(0, splitAt).trim();
    const pay = part.slice(splitAt + 1).trim();
    if (!location || !pay || !/\d/.test(pay)) return [{ location: null, pay: text }];
    bands.push({ location, pay: `${pay}${tail}` });
  }
  return bands;
}

export function jobSalaryBands(job: {
  salary?: string | null;
  description?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  title?: string | null;
  type?: string | null;
  hoursPerWeek?: number | null;
}): JobSalaryBand[] {
  return splitDisplayedSalaryBands(formatJobSalary(job));
}

export function formatSalaryForStorage(raw?: string | null): string {
  const display = formatSalaryDisplay(raw);
  return display === "Salary listed" ? (raw || "").trim() : display;
}

/** Exact pay text for the database. Cards round it when they render. */
export function salaryTextForSourced(args: {
  raw?: string | null;
  currency?: string | null;
  min?: number | null;
  max?: number | null;
  period?: string | null;
}): string {
  const raw = (args.raw || "").trim();
  const code = (args.currency || "").trim().toUpperCase();
  const low = args.min ?? args.max;
  const high = args.max ?? args.min;
  if (raw && /;/.test(raw) && /\d/.test(raw)) return raw;
  if (code && low != null) {
    if (payBoundsAreZero(low, high)) return "";
    const period = args.period || "year";
    const band = high != null && high !== low ? `${code} ${low}–${high} a ${period}` : `${code} ${low} a ${period}`;
    return /\bOTE\b/i.test(raw) ? `${band} OTE` : band;
  }
  return formatSalaryForStorage(raw);
}

export const EMPLOYER_PAY_CURRENCIES = ["USD", "CAD", "GBP", "EUR"] as const;
export type EmployerPayCurrency = (typeof EMPLOYER_PAY_CURRENCIES)[number];

export function employerPayCurrency(raw?: string | null): EmployerPayCurrency {
  const text = raw || "";
  if (/\bCAD\b|CA\$/i.test(text)) return "CAD";
  if (/\bGBP\b|£/i.test(text)) return "GBP";
  if (/\bEUR\b|€/i.test(text)) return "EUR";
  return "USD";
}

/** Numbers without a currency stay USD. CAD, GBP, and EUR stay in that currency. */
export function formatEmployerSalaryForStorage(raw?: string | null): string {
  const text = (raw || "").replace(/\u00a0/g, " ").trim();
  if (!text) return "";
  if (/(USD|EUR|GBP|CAD|AUD|CHF|\$|€|£|¥)/i.test(text)) return formatSalaryForStorage(text);
  return formatSalaryForStorage(`$${text}`);
}
