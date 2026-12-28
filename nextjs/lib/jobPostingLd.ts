import { chooseOfficialSalary, parseSalaryFromText, payBoundsAreZero, type ParsedSalary, type SalaryPeriod } from "./sourcing/normalization/salary";
import { listingSalaryText, salaryPlaceHint } from "./formatSalary";
import { geographyLabel, inferWorkMode } from "./workMode";
import { isLiveBoardJob } from "./liveBoard";
import { applyUrlLooksUsable } from "./jobs/applyLinkHealth";
import type { Job } from "../types";
import { displayJobTitle } from "./displayTitle";
import { countryIdsNamedIn, parsePlaceText } from "./placeCatalog";

const PERIOD_UNIT: Record<SalaryPeriod, string> = {
  year: "YEAR",
  month: "MONTH",
  day: "DAY",
  hour: "HOUR",
};

export function googleEmploymentType(type?: string | null): string {
  switch (type) {
    case "Full-time":
      return "FULL_TIME";
    case "Part-time":
      return "PART_TIME";
    case "Contract":
    case "Freelance":
      return "CONTRACTOR";
    case "Temporary":
      return "TEMPORARY";
    case "Internship":
      return "INTERN";
    default:
      return "OTHER";
  }
}

export function countryFromLocation(text?: string | null): string | undefined {
  return countriesInLocation(text)[0];
}

const PLACE_ISO: Record<string, string> = {
  us: "US",
  canada: "CA",
  uk: "GB",
  ireland: "IE",
  germany: "DE",
  france: "FR",
  netherlands: "NL",
  spain: "ES",
  italy: "IT",
  sweden: "SE",
  norway: "NO",
  denmark: "DK",
  finland: "FI",
  poland: "PL",
  portugal: "PT",
  belgium: "BE",
  austria: "AT",
  switzerland: "CH",
  "czech republic": "CZ",
  romania: "RO",
  india: "IN",
  singapore: "SG",
  japan: "JP",
  china: "CN",
  "hong kong": "HK",
  "south korea": "KR",
  taiwan: "TW",
  australia: "AU",
  "new zealand": "NZ",
};

function derivedCountryCodes(text: string): string[] {
  const codes = new Set<string>();
  for (const id of parsePlaceText(text).ids) {
    const code = PLACE_ISO[id];
    if (code) codes.add(code);
  }
  return [...codes];
}

/** Places the catalog does not list, named outright in the location line. */
const EXTRA_COUNTRY: Array<[RegExp, string]> = [
  [/\bbrazil\b/i, "BR"],
  [/\bcolombia\b/i, "CO"],
  [/\bphilippines\b/i, "PH"],
  [/\bbuenos aires\b/i, "AR"],
  [/\bbelgrade\b/i, "RS"],
  [/\bzagreb\b/i, "HR"],
  [/\bjakarta\b/i, "ID"],
];

function uniqueCodes(codes: string[]) {
  const found: string[] = [];
  for (const code of codes) {
    if (code && !found.includes(code)) found.push(code);
  }
  return found;
}

/** ISO countries in one location phrase. Each phrase is read on its own so a repeated name is not glued into one token. */
function isoFromText(text?: string | null): string[] {
  const value = (text || "").trim();
  if (!value) return [];
  const fromCatalog = countryIdsNamedIn(value)
    .map((id) => PLACE_ISO[id])
    .filter((code): code is string => Boolean(code));
  const extra = EXTRA_COUNTRY.filter(([pattern]) => pattern.test(value)).map(([, code]) => code);
  return uniqueCodes([...countriesInLocation(value), ...fromCatalog, ...derivedCountryCodes(value), ...extra]);
}

/** One ISO country for a street address. A city or a state counts. Two countries are not guessed. */
function addressCountryFor(parts: string[]): string | undefined {
  const codes = uniqueCodes(parts.flatMap((part) => isoFromText(part)));
  if (codes.length !== 1) return undefined;
  return codes[0];
}

/** Several offices in one location line. Each place keeps its own country. */
function placesForSegments(text: string) {
  const parts = text.split(";").map((part) => part.trim()).filter((part) => part.length > 1);
  if (parts.length < 2) return null;
  const places = [];
  for (const part of parts) {
    const code = addressCountryFor([part]);
    if (!code) return null;
    const city = parsePlaceText(part).cities[0]?.label;
    places.push({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(city ? { addressLocality: city } : {}),
        addressCountry: code,
      },
    });
  }
  return places;
}

function countriesInLocation(text?: string | null): string[] {
  const t = (text || "").toLowerCase();
  if (!t) return [];
  const found: string[] = [];
  if (
    /\bunited states\b|\bu\.s\.a\.?\b|\busa\b/.test(t) ||
    /\bremote\s*[-–,(]\s*us\b/.test(t) ||
    /\bremote\s+in\s+the\s+us\b/.test(t) ||
    /\bremote\s+us\b/.test(t) ||
    /\bus\s*[-–]?\s*remote\b/.test(t) ||
    /\bus-remote\b/.test(t) ||
    /\(\s*us\s*\)/.test(t)
  ) {
    found.push("US");
  }
  if (/\bcanada\b/.test(t)) found.push("CA");
  if (/\bunited kingdom\b|\bu\.k\.?\b|\bengland\b/.test(t)) found.push("GB");
  return found;
}

const US_STATE_ABBR = new Set(
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(
    " ",
  ),
);

/** EU members this board already names. The UK, Norway, and Switzerland are not in this set. */
const EU_APPLICANT_CODES = ["IE", "DE", "FR", "NL", "ES", "IT", "SE", "DK", "FI", "PL", "PT", "BE", "AT", "CZ", "RO"];

function codesFromWholePlace(text: string): string[] {
  return uniqueCodes(
    parsePlaceText(text).countries.flatMap((label) =>
      countryIdsNamedIn(label)
        .map((id) => PLACE_ISO[id])
        .filter((code): code is string => Boolean(code)),
    ),
  );
}

/** A region in the location line, used only when the line names no country. */
function regionApplicantCodes(text: string): string[] {
  const value = text.toLowerCase();
  if (/\bnorth america\b/.test(value)) return ["US", "CA"];
  if (/\b(?:eu|european union)\b/.test(value)) return EU_APPLICANT_CODES;
  return [];
}

const NOT_A_PLACE_COUNTRY = /^(not specified|international|worldwide|global|north america|europe|asia|oceania)$/i;

function geographyCountryCodes(job: {
  location?: string | null;
  remotePolicy?: string | null;
  description?: string | null;
  title?: string | null;
}): string[] {
  const label = geographyLabel(job).trim();
  if (!label || NOT_A_PLACE_COUNTRY.test(label)) return [];
  return uniqueCodes(
    label.split(/\s+or\s+/i).flatMap((part) =>
      countryIdsNamedIn(part)
        .map((id) => PLACE_ISO[id])
        .filter((code): code is string => Boolean(code)),
    ),
  );
}

function namesUsStateList(text: string) {
  const stateList = text.match(/following states:\s*([a-z]{2}(?:\s*,\s*[a-z]{2})+)/i);
  if (!stateList) return false;
  const codes = stateList[1].split(",").map((item) => item.trim().toUpperCase());
  return codes.filter((code) => US_STATE_ABBR.has(code)).length >= 2;
}

function namesUsRemoteHubs(text: string) {
  const hubs = text.match(/\bwork remotely from\b[^.]{0,180}/i);
  if (!hubs) return false;
  const codes = codesFromWholePlace(hubs[0]);
  return codes.length === 1 && codes[0] === "US";
}

function countriesInDescription(text?: string | null): string[] {
  const t = text || "";
  const found: string[] = [];
  if (
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+the\s+united states\b/i.test(t) ||
    /\bremote\s+(?:within|in|across)\s+the\s+united states\b/i.test(t) ||
    /\b(?:united states|u\.s\.|usa)\s+only\b/i.test(t) ||
    /\bmust work from the (?:usa|u\.s\.a?\.?|united states)\b/i.test(t) ||
    /\bauthorized to work for any u\.s\. employer\b/i.test(t) ||
    /\b(?:within|inside)\s+the\s+(?:continental\s+)?(?:us|u\.s\.a?\.?|united states)\b/i.test(t) ||
    /\bcontinental\s+(?:us|u\.s\.a?\.?|united states)\b/i.test(t) ||
    /\bremote,?\s+(?:in\s+the\s+)?(?:united states|u\.s\.a?\.?|usa)\b/i.test(t) ||
    /\b(?:location(?:\s+and\s+work\s+arrangement)?|work arrangement|work location)\b[^.\n]{0,80}\b(?:remote,?\s+)?(?:united states|u\.s\.a?\.?|usa)\b/i.test(t) ||
    /\b(?:works?|working)\s+remotely\s+across\s+locations\s+in\s+the\s+united\s+states\b/i.test(t) ||
    namesUsStateList(t) ||
    namesUsRemoteHubs(t)
  ) {
    found.push("US");
  }
  if (/\bworks? remotely across locations in the united states and (?:ontario,?\s+)?canada\b/i.test(t)) {
    found.push("CA");
  }
  if (
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+canada\b/i.test(t) ||
    /\bremote\s+(?:within|in|across)\s+canada\b/i.test(t) ||
    /\bcanada\s+only\b/i.test(t)
  ) {
    found.push("CA");
  }
  if (
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+the\s+united kingdom\b/i.test(t) ||
    /\b(?:uk|u\.k\.|united kingdom)\s+only\b/i.test(t)
  ) {
    found.push("GB");
  }
  return uniqueCodes(found);
}

/** Countries an applicant must be in. Location wins. The description counts only for an explicit restriction. */
export function applicantCountries(job: { location?: string | null; remotePolicy?: string | null; description?: string | null }): string[] {
  const fromLocation = countriesInLocation(`${job.location || ""} ${job.remotePolicy || ""}`);
  if (fromLocation.length) return fromLocation;
  return countriesInDescription(job.description);
}

const OTHER_CURRENCY = /\b(?:CAD|AUD|EUR|GBP|NZD|CHF|SGD|HKD|INR|JPY|SEK|NOK|DKK|PLN|CZK)\b|CA\$|A\$|€|£/i;

function placeConfirmsUsd(job: Job) {
  return applicantCountries(job).length === 1 && applicantCountries(job)[0] === "US";
}

/** A bare $ is not a named currency. USD is used only when the posting or the place says the United States. */
function salaryForGoogle(job: Job, parsed: ParsedSalary | null): ParsedSalary | null {
  if (!parsed?.salary_currency) return null;
  if (parsed.salary_currency !== "USD") return parsed;
  const named = /\bUSD\b|US\$/i.test(`${job.salary || ""}\n${job.description || ""}`);
  if (named || placeConfirmsUsd(job)) return parsed;
  return null;
}

function structuredSalary(job: Job): ParsedSalary | null {
  const split = listingSalaryText(job);
  const base = split.match(/\bBase:\s*([A-Z]{3})\s*(\d+)[–-](\d+)/);
  if (base) {
    return salaryForGoogle(job, {
      salary_text_raw: split,
      salary_amount_min: Number(base[2]),
      salary_amount_max: Number(base[3]),
      salary_currency: base[1],
      salary_period: "year",
      salary_present: true,
      salary_confidence: "high",
      salary_detected_from: "text_comp_section",
      salary_parse_notes: ["base_and_ote"],
    });
  }
  const columnCurrency = (job.salaryCurrency || "USD").toUpperCase();
  const monthly = /\b(?:month|hour|day)\b/i.test(job.salary || "");
  if (
    !monthly &&
    columnCurrency === "USD" &&
    typeof job.salaryMin === "number" &&
    typeof job.salaryMax === "number" &&
    job.salaryMin > 0 &&
    job.salaryMax > job.salaryMin
  ) {
    return salaryForGoogle(job, {
      salary_text_raw: job.salary || "",
      salary_amount_min: job.salaryMin,
      salary_amount_max: job.salaryMax,
      salary_currency: "USD",
      salary_period: "year",
      salary_present: true,
      salary_confidence: "high",
      salary_detected_from: "text_comp_section",
      salary_parse_notes: [],
    });
  }
  const description = job.description || "";
  const official = chooseOfficialSalary(description, salaryPlaceHint(job));
  if (official.salary_present && official.salary_currency && (official.salary_amount_min != null || official.salary_amount_max != null)) {
    return salaryForGoogle(job, official);
  }
  const stored = parseSalaryFromText(job.salary || "");
  const oteFloor =
    stored.salary_amount_max == null &&
    /\b(ote|on-target earnings|on target earnings)\b/i.test(`${job.salary || ""}\n${description}`);
  if (oteFloor) return null;
  const conflicting = official.salary_parse_notes.includes("multiple_salary_bands");
  const storedNamesCurrency = OTHER_CURRENCY.test(job.salary || "") || /\bUSD\b|US\$/i.test(job.salary || "");
  if (conflicting || (OTHER_CURRENCY.test(description) && !storedNamesCurrency)) return null;
  const storedHasRange =
    stored.salary_amount_min != null &&
    stored.salary_amount_max != null &&
    stored.salary_amount_min !== stored.salary_amount_max;
  if (!storedHasRange) {
    const fromPosting = parseSalaryFromText(description);
    const postingHasRange =
      fromPosting.salary_present &&
      fromPosting.salary_currency &&
      fromPosting.salary_period &&
      fromPosting.salary_amount_min != null &&
      fromPosting.salary_amount_max != null &&
      fromPosting.salary_amount_min !== fromPosting.salary_amount_max;
    const sameFloor = stored.salary_amount_min == null || stored.salary_amount_min === fromPosting.salary_amount_min;
    if (postingHasRange && sameFloor) return salaryForGoogle(job, fromPosting);
  }
  if (!stored.salary_present || !stored.salary_currency) return null;
  return salaryForGoogle(job, stored);
}

function postedDate(job: Job): Date | null {
  const ts = job.timestamp;
  if (typeof ts === "number" && Number.isFinite(ts) && ts > 0) {
    const ms = ts < 1e12 ? ts * 1000 : ts;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** A source posting is offered to Google only for this long after its own date. */
export const GOOGLE_JOB_OFFER_MS = 30 * 24 * 60 * 60 * 1000;

/** When CareersPal stops offering this source date to Google. This is not an employer close date. */
export function googleOfferEndsMs(job: { timestamp?: number | null }): number | null {
  const posted = postedDate(job as Job);
  if (!posted) return null;
  return posted.getTime() + GOOGLE_JOB_OFFER_MS;
}

/** True only when the source posting date is present and still inside the Google offer window. */
export function isFreshSourcePosting(job: { timestamp?: number | null }, now = Date.now()): boolean {
  const ends = googleOfferEndsMs(job);
  return ends != null && now < ends;
}

function isHttpApply(url?: string | null) {
  const value = (url || "").trim();
  if (!applyUrlLooksUsable(value)) return false;
  if (value.startsWith("mailto:") || (value.includes("@") && !value.includes("://"))) return false;
  return value.startsWith("http://") || value.startsWith("https://") || !value.startsWith("/");
}

const COUNTRY_ONLY = new Set([
  "United States",
  "Canada",
  "United Kingdom",
  "International",
  "Worldwide",
  "Global",
  "US",
  "USA",
  "Not specified",
]);

/** Google's JobPosting examples use these country names, not ISO codes. */
const APPLICANT_COUNTRY_NAME: Record<string, string> = {
  US: "USA",
  CA: "Canada",
  GB: "United Kingdom",
  IE: "Ireland",
  DE: "Germany",
  FR: "France",
  NL: "Netherlands",
  ES: "Spain",
  IT: "Italy",
  SE: "Sweden",
  NO: "Norway",
  DK: "Denmark",
  FI: "Finland",
  PL: "Poland",
  PT: "Portugal",
  BE: "Belgium",
  AT: "Austria",
  CH: "Switzerland",
  CZ: "Czech Republic",
  RO: "Romania",
  IN: "India",
  SG: "Singapore",
  JP: "Japan",
  CN: "China",
  HK: "Hong Kong",
  KR: "South Korea",
  TW: "Taiwan",
  AU: "Australia",
  NZ: "New Zealand",
  BR: "Brazil",
  CO: "Colombia",
  PH: "Philippines",
  AR: "Argentina",
  RS: "Serbia",
  HR: "Croatia",
  ID: "Indonesia",
};

function applicantCountryName(code: string) {
  return APPLICANT_COUNTRY_NAME[code] || code;
}

function applicantLocationValue(codes: string[]) {
  const places = codes.map((code) => ({ "@type": "Country" as const, name: applicantCountryName(code) }));
  return places.length === 1 ? places[0] : places;
}

function isCountryOnlyLabel(value: string) {
  return COUNTRY_ONLY.has(value.trim());
}

/** Keep paragraph breaks. Google requires them and ignores a single collapsed line. */
function jobPostingDescription(value: string) {
  const text = value
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|ul|ol)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (text.length <= 12000) return text;
  const cut = text.slice(0, 12000);
  const lastBreak = cut.lastIndexOf("\n");
  return (lastBreak > 8000 ? cut.slice(0, lastBreak) : cut).trim();
}

export function shouldEmitJobPosting(job: Job): boolean {
  if (job.status && job.status !== "published") return false;
  if (!isLiveBoardJob(job)) return false;
  if (!postedDate(job)) return false;
  if (!job.title?.trim() || !job.company?.trim()) return false;
  if (!jobPostingDescription(job.description || "")) return false;
  return isHttpApply(job.applyUrl);
}

/** The JSON-LD the public page emits. A live role stays in the index while its markup is valid. */
export function publicJobPostingLd(job: Job, canonicalUrl: string, now = Date.now()) {
  return buildJobPostingLd(job, canonicalUrl, now);
}

export function buildJobPostingLd(job: Job, canonicalUrl: string, now = Date.now()) {
  if (!shouldEmitJobPosting(job)) return null;
  // Expired markup comes off. The public description stays on the page.
  if (!isFreshSourcePosting(job, now)) return null;

  const posted = postedDate(job);
  const datePosted = posted ? posted.toISOString() : undefined;
  // validThrough is the source posting date plus the Google offer window.
  // A window that has already ended stays in the past. Moving it forward would offer a stale role as fresh.
  const offerEnds = googleOfferEndsMs(job);
  const validThrough = offerEnds != null ? new Date(offerEnds).toISOString() : undefined;

  const parsed = structuredSalary(job);
  const period = parsed?.salary_period;
  const min = parsed?.salary_amount_min;
  const max = parsed?.salary_amount_max;
  const currency = (parsed?.salary_currency || "").toUpperCase();
  const baseSalary =
    parsed && currency && period && (min != null || max != null) && !payBoundsAreZero(min, max)
      ? {
          "@type": "MonetaryAmount",
          currency,
          value: {
            "@type": "QuantitativeValue",
            ...(min != null ? { minValue: min } : {}),
            ...(max != null ? { maxValue: max } : {}),
            unitText: PERIOD_UNIT[period],
          },
        }
      : undefined;

  const workMode = inferWorkMode(job);
  const loc = (job.location || "").trim();
  const place = geographyLabel(job);
  const specificPlace = place && !isCountryOnlyLabel(place) ? place : "";
  const remote = workMode === "Remote" || /^remote\b/i.test(loc);
  const described = applicantCountries(job);
  const wholePlace = codesFromWholePlace(loc);
  // A known city such as Dublin in "US-CA-Dublin" is one country on the page.
  // A hyphen split that also sees "US" must not throw that city away.
  const geoCodes = wholePlace.length === 1 ? [] : geographyCountryCodes(job);
  const splitPlace = uniqueCodes([
    ...isoFromText(loc),
    ...isoFromText(job.remotePolicy),
    ...isoFromText(specificPlace),
  ]);
  const placeCodes = wholePlace.length === 1 ? wholePlace : splitPlace;
  const specific = uniqueCodes([...described, ...placeCodes, ...geoCodes]);
  const applicantCodes = specific.length
    ? specific
    : uniqueCodes([...regionApplicantCodes(`${loc} ${job.remotePolicy || ""}`), ...isoFromText(job.title)]);
  const country =
    (wholePlace.length === 1 ? wholePlace[0] : undefined) ||
    addressCountryFor([loc, job.remotePolicy || "", specificPlace]) ||
    (applicantCodes.length === 1 ? applicantCodes[0] : undefined);
  const hasCity = (text: string) => parsePlaceText(text).cities.length > 0;
  const placeFor = (locality?: string) => {
    if (!country) return null;
    if (remote && locality && !hasCity(locality)) return null;
    return {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        ...(locality ? { addressLocality: locality } : {}),
        addressCountry: country,
      },
    };
  };

  const logo = (job.logo || "").trim();
  const website = (job.companyWebsite || "").trim();
  const atsHost = /greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com/i.test(website);

  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: displayJobTitle(job.title),
    description: jobPostingDescription(job.description || ""),
    datePosted,
    ...(validThrough ? { validThrough } : {}),
    ...(googleEmploymentType(job.type) !== "OTHER" ? { employmentType: googleEmploymentType(job.type) } : {}),
    url: canonicalUrl,
    identifier: {
      "@type": "PropertyValue",
      name: job.company,
      value: job.id,
    },
    hiringOrganization: {
      "@type": "Organization",
      name: job.company,
      sameAs: website && !atsHost ? website : undefined,
      logo: logo || undefined,
    },
  };

  if (baseSalary) ld.baseSalary = baseSalary;

  if (remote && applicantCodes.length) {
    ld.jobLocationType = "TELECOMMUTE";
    ld.applicantLocationRequirements = applicantLocationValue(applicantCodes);
  }
  const cityLabels = parsePlaceText(loc).cities.map((city) => city.label);
  const atsCityCode = /^[A-Z]{2}-[A-Z]{2}-/.test(loc);
  if (atsCityCode && wholePlace.length === 1 && cityLabels.length && !remote) {
    const places = cityLabels.map((locality) => placeFor(locality)).filter((place) => place != null);
    if (places.length === 1) ld.jobLocation = places[0];
    else if (places.length > 1) ld.jobLocation = places;
  } else if (workMode === "Hybrid" && specificPlace) {
    const parts = specificPlace.split(/\s+or\s+/i).map((part) => part.trim()).filter((part) => part.length > 1);
    const places = (parts.length > 1 ? parts : [specificPlace]).map((locality) => placeFor(locality)).filter((place) => place != null);
    if (places.length === 1) ld.jobLocation = places[0];
    else if (places.length > 1) ld.jobLocation = places;
  } else if (specificPlace) {
    const place = placeFor(specificPlace);
    if (place) ld.jobLocation = place;
  } else if (loc && !isCountryOnlyLabel(loc) && !/^(remote|hybrid)(\b|[\s•·-])/i.test(loc)) {
    const place = placeFor(loc);
    if (place) ld.jobLocation = place;
  } else if (!remote && country) {
    const place = placeFor();
    if (place) ld.jobLocation = place;
  }

  if (!ld.jobLocation && !ld.applicantLocationRequirements) {
    const places = placesForSegments(loc);
    if (places) ld.jobLocation = places;
  }
  if (workMode === "Hybrid" && applicantCodes.length && !ld.applicantLocationRequirements) {
    ld.applicantLocationRequirements = applicantLocationValue(applicantCodes);
  }
  if (remote && !ld.applicantLocationRequirements) delete ld.jobLocationType;
  if (!ld.jobLocation && !ld.applicantLocationRequirements) return null;

  return ld;
}
