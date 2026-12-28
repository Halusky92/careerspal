import { formatPlaceText } from "./placeCatalog";

export type WorkMode = "Remote" | "Hybrid" | "Onsite";

type WorkModeInput = {
  title?: string | null;
  remotePolicy?: string | null;
  location?: string | null;
  description?: string | null;
};

const officeSchedule =
  /\b(mondays?,\s*tuesdays?\s*and\s*thursdays?|anchor days|in-office days|office days|days in (the |our )?office)\b/i;
const basedInOffice = /\bbased in (our |the )?[a-z0-9 .,'-]{2,40} office\b/i;
const requiredHybrid =
  /\bhybrid (schedule|positions?)\b|\bpartially remote\b|\b[1-3]\s*[-–]\s*[2-4]\s+days\b|\b(?:one|two|three|[1-3])\s+days\s+(?:a|per)\s+week\b|\bminimum of [1-3]\s+days\b/i;
/** Four or five days in the office, or 3+ days a week, is the full week, not a hybrid schedule. */
const onsiteWeek =
  /\b(?:4|5|four|five)\s+days?\s+(?:a|per)\s+week\s+in[-\s]?(?:the\s+|our\s+)?office\b|\b3\s*\+\s*days?\s+(?:a|per)\s+week\b/i;
/** "Hybrid role" counts only when that sentence is about the office, not a mix of duties. */
const hybridRoleIsOffice =
  /[^.?\n]*\bhybrid role\b[^.?\n]*\b(?:office|on-?site|on site|in-office|days?\s+(?:a|per)\s+week)\b|[^.?\n]*\b(?:office|on-?site|on site|in-office)\b[^.?\n]*\bhybrid role\b/i;
/** "on site staff" is a clinical site, not a workplace label. */
const onsiteWord =
  /\b(?:on-site|onsite)\b|\bon site\b(?!\s+staff\b)|\bin-office\b|\bin office\b|\boffice-based\b|#li-onsite\b/i;
const daysFromHome =
  /\b(?:one|two|three|[1-3])\s+days?\s+(?:(?:a|per)\s+week\s+)?(?:working\s+)?(?:from home|wfh)\b/i;
/** Occasional office attendance is hybrid, even when the posting also says remote-first. */
const occasionalOffice =
  /\b(?:join(?:ing)? us in the office|in the office|office presence)\b[^.]{0,80}\boccasionally\b|\boccasionally\b[^.]{0,80}\b(?:office|in[- ]person)\b|\bexpect to join us in the office\b/i;

export function postingRequiresOccasionalOffice(text?: string | null) {
  return occasionalOffice.test(text || "");
}
const remotePhrase =
  /\bfully remote\b|\bremote-first\b|\bremote \(global\)\b|\bwork from home\b|\bworking from home\b|\bwfh\b|\bdistributed team\b|#li-remote\b|\blocation:\s*remote\b(?!-)|\b(?:this|the) (?:role|position) is remote\b/i;
const explicitHybridPhrase =
  /\b(?:this|the) (?:role|position) is hybrid\b|\bhybrid (?:schedule|positions?|workplace|work(?:ing)?(?: model)?|environment|rhythm)\b|\bhybrid of\b|#li-hybrid\b|\(\s*hybrid\s*\)|\|\s*hybrid\b/i;
const splitWeek = /[^.?\n]*\bon-?site\b[^.?\n]*\bremote\b|[^.?\n]*\bremote work\b[^.?\n]*\bon-?site\b/i;

export type WorkModeRead = { mode: WorkMode | ""; conflict: boolean };

function stripWorkplaceBoilerplate(text: string) {
  return text
    .replace(/\b(?:we are|we're) a remote-first company\b/gi, " ")
    .replace(/\bhybrid-hub\b/gi, " ")
    .replace(/\bor hybrid\b[^.\n]{0,80}\bif you(?:'re| are) local\b/gi, " ")
    .replace(/\bhybrid of on-?site and remote(?: work)?\b/gi, " ");
}

function singlePlaceMode(part: string): WorkMode | "" | "mixed" {
  const hybrid = /\bhybrid\b/i.test(part);
  const onsite = onsiteWord.test(part);
  const remote = /\b(?:wfh|work from home|remote-first)\b/i.test(part) || /\bremote\b(?!-)/i.test(part);
  const hits = [hybrid, onsite, remote].filter(Boolean).length;
  if (hits > 1) return "mixed";
  if (!hits) return "";
  if (remote && /\bor\s+remote\b/i.test(part) && !/^\s*remote\b/i.test(part)) return "";
  if (hybrid) return "Hybrid";
  if (onsite) return "Onsite";
  return "Remote";
}

/** A city, country, or region alone is not a work mode. */
function locationMode(location: string): WorkMode | "" | "mixed" {
  const text = location.trim();
  if (!text) return "";
  const parts = text.split(/\s*(?:;|\|)\s*/).filter(Boolean);
  if (parts.length > 1) {
    const modes = parts.map((part) => singlePlaceMode(part));
    if (modes.includes("mixed")) return "mixed";
    const present = modes.filter((mode): mode is WorkMode => mode === "Remote" || mode === "Hybrid" || mode === "Onsite");
    const unique = new Set(present);
    if (unique.size > 1) return "mixed";
    if (present.length !== parts.length) return "";
    return present[0] || "";
  }
  return singlePlaceMode(text);
}

function structuredMode(policy: string): WorkMode | "" | "mixed" {
  const text = policy.trim().replace(/[_]+/g, " ");
  if (!text) return "";
  if (/\bin[-\s]?person\b/i.test(text) && !/\bhybrid\b/i.test(text) && !/\bremote\b/i.test(text)) return "Onsite";
  return singlePlaceMode(text);
}

/** A single ATS workplace value. Mixed or empty values stay unset. */
export function structuredWorkplace(value: string | null | undefined): WorkMode | null {
  const mode = structuredMode(value || "");
  return mode === "Remote" || mode === "Hybrid" || mode === "Onsite" ? mode : null;
}

function textMode(job: WorkModeInput): WorkMode | "" | "mixed" {
  const title = job.title || "";
  const location = (job.location || "").trim();
  const description = (job.description || "").slice(0, 20000);
  const raw = `${title}\n${description}`;
  const blob = stripWorkplaceBoilerplate(raw);
  const loc = locationMode(location);
  if (loc === "mixed") return "mixed";

  const weekOnsite = onsiteWeek.test(raw);
  const scheduleHybrid =
    !weekOnsite &&
    (officeSchedule.test(raw) ||
      requiredHybrid.test(blob) ||
      daysFromHome.test(raw) ||
      hybridRoleIsOffice.test(blob) ||
      splitWeek.test(raw) ||
      occasionalOffice.test(raw));
  const modes = new Set<WorkMode>();
  if (weekOnsite) modes.add("Onsite");
  else if (scheduleHybrid) modes.add("Hybrid");
  else {
    if (/\bin-?person\b/i.test(title) || onsiteWord.test(blob) || basedInOffice.test(blob) || loc === "Onsite") modes.add("Onsite");
    if (/\bhybrid\b/i.test(title) || explicitHybridPhrase.test(blob) || loc === "Hybrid") modes.add("Hybrid");
  }
  const saysFullyRemote = /\b(fully remote|100% remote|remote-only)\b/i.test(raw);
  const titleRemote = Boolean(titleCountry(title)) || /[-–(]\s*remote\b/i.test(title);
  const remoteBlob = blob.replace(daysFromHome, " ").replace(/\blocation:\s*remote\b[^.\n]{0,80}\bor\b/gi, " ");
  const saysRemote = remotePhrase.test(remoteBlob) || titleRemote || loc === "Remote";
  if (scheduleHybrid && saysFullyRemote) modes.add("Remote");
  else if (!scheduleHybrid && !weekOnsite && saysRemote) modes.add("Remote");
  else if ((scheduleHybrid || weekOnsite) && loc === "Remote") modes.add("Remote");

  if (modes.size > 1) return "mixed";
  if (modes.size === 1) return [...modes][0];
  return "";
}

/**
 * Remote, hybrid, and on-site come from an explicit phrase or the ATS workplace field.
 * A city is not on-site. A structured field that disagrees with the posting is not resolved here.
 */
export function workModeDecision(job: WorkModeInput): WorkModeRead {
  const structured = structuredMode(job.remotePolicy || "");
  const fromText = textMode(job);
  if (structured === "mixed" || fromText === "mixed") return { mode: "", conflict: true };
  if (structured && fromText && structured !== fromText) return { mode: "", conflict: true };
  if (structured) return { mode: structured, conflict: false };
  if (fromText) return { mode: fromText, conflict: false };
  return { mode: "", conflict: false };
}

export function inferWorkMode(job: WorkModeInput): WorkMode | "" {
  return workModeDecision(job).mode;
}

/** A title suffix such as "US Remote" names the place. A country mentioned only in the body does not. */
function titleCountry(title: string): "United States" | "Canada" | "United Kingdom" | null {
  const text = title.trim();
  if (!text) return null;
  if (/\b(?:us|u\.s\.|usa|united states)\s+remote\b/i.test(text) || /\bremote\b(?:\s*[-–—(]\s*|\s+)(?:us|u\.s\.|usa)\b/i.test(text)) {
    return "United States";
  }
  if (/\bcanada\s+remote\b/i.test(text) || /\bremote\b(?:\s*[-–—(]\s*|\s+)canada\b/i.test(text)) return "Canada";
  if (/\b(?:uk|u\.k\.|united kingdom)\s+remote\b/i.test(text)) return "United Kingdom";
  return null;
}

export function workModeLabel(job: WorkModeInput) {
  return inferWorkMode(job);
}

function tidyLocationSeparators(value: string) {
  return value.replace(/(?:\s*•\s*){2,}/g, " • ").replace(/\s+/g, " ").trim();
}

/** Location as shown on the detail. Does not invent a city or a country. */
export function publicLocationLabel(job: WorkModeInput): string {
  const location = (job.location || "").trim();
  const mode = inferWorkMode(job);
  const place = geographyLabel(job);
  if (mode === "Hybrid" && /\bremote\b/i.test(`${location} ${job.remotePolicy || ""}`) && !/\bhybrid\b/i.test(location)) {
    return place && place !== "Not specified" ? tidyLocationSeparators(`Hybrid • ${place}`) : "Hybrid";
  }
  if ((mode === "Remote" || mode === "Hybrid") && place && place !== "Not specified" && (!location || /^(remote|hybrid)$/i.test(location))) {
    return tidyLocationSeparators(`${mode} • ${place}`);
  }
  if (location) return tidyLocationSeparators(location);
  return mode === "Remote" ? "Remote" : "";
}

function explicitCountry(text: string): "United States" | "Canada" | "United Kingdom" | null {
  const us =
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+the\s+united states\b/i.test(text) ||
    /\bremote\s+(?:within|in|across)\s+the\s+united states\b/i.test(text) ||
    /\b(?:united states|u\.s\.|usa|us)\s+only\b/i.test(text) ||
    /\bcontinental\s+(?:us|u\.s\.|united states)\b/i.test(text) ||
    /\blocated in the\s+(?:continental\s+)?(?:us|u\.s\.|united states)\b/i.test(text);
  const canada =
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+canada\b/i.test(text) ||
    /\bremote\s+(?:within|in|across)\s+canada\b/i.test(text) ||
    /\bcanada\s+only\b/i.test(text);
  const uk =
    /\b(?:within|anywhere in|based in|located in|authorized to work in|eligible to work in)\s+the\s+united kingdom\b/i.test(text) ||
    /\b(?:uk|u\.k\.|united kingdom)\s+only\b/i.test(text);
  const hits = [us, canada, uk].filter(Boolean).length;
  if (hits !== 1) return null;
  if (us) return "United States";
  if (canada) return "Canada";
  return "United Kingdom";
}

function statedReach(text: string): "International" | "Worldwide" | "Global" | null {
  const worldwide = /\b(worldwide|world-wide|anywhere in the world|work from anywhere|work anywhere)\b/i.test(text);
  const international = /\binternational(?:ly)?\b/i.test(text);
  const globalRemote =
    /\bremote\b(?:\s|\(|-|\/){0,3}global\b/i.test(text) || /\bglobal\b(?:\s|\)|-|\/){0,3}remote\b/i.test(text);
  const hits = [worldwide, international, globalRemote].filter(Boolean).length;
  if (hits !== 1) return null;
  if (worldwide) return "Worldwide";
  if (international) return "International";
  return "Global";
}

/** A company sentence about customers or sales is not the place the role is hired. */
function statedDescriptionReach(text: string): "International" | "Worldwide" | "Global" | null {
  const worldwide =
    /\b(?:this role|the role|this position|the position|employees|candidates|applicants)\b[^.]{0,80}\b(?:worldwide|world-wide|anywhere in the world)\b/i.test(text) ||
    /\bwork from anywhere\b(?!\s+in\b)/i.test(text) ||
    /\bwork anywhere\b(?!\s+in\b)/i.test(text);
  const international =
    /\bopen to international candidates\b/i.test(text) ||
    /\binternational\s+(?:candidates|applicants|employees|hires)\b/i.test(text);
  const globalRemote =
    /\bremote\b(?:\s|\(|-|\/){0,3}global\b/i.test(text) || /\bglobal\b(?:\s|\)|-|\/){0,3}remote\b/i.test(text);
  const hits = [worldwide, international, globalRemote].filter(Boolean).length;
  if (hits !== 1) return null;
  if (worldwide) return "Worldwide";
  if (international) return "International";
  return "Global";
}

function tidyStatedPlaces(raw: string): string | null {
  const text = raw
    .replace(/^(?:either|one of)\s+/i, "")
    .split(/\b(?:because|where|and we|we work|our anchor)\b/i)[0]
    .replace(/[.;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length < 3 || text.length > 80) return null;
  if (!/[A-Za-z]/.test(text)) return null;
  return text;
}

/** Cities the posting names as the place for this role. A company headquarters is not a work location. */
function statedRoleCities(description: string): string | null {
  const text = description.slice(0, 4000);
  const patterns = [
    /(?:this role|the role|this position|the position)\s+(?:can be|may be|will be|is|are)\s+based in\s+([^.]{3,90})/i,
    /(?:candidates?|applicants?)\s+(?:must|should|need to|will)\s+be based in\s+([^.]{3,90})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const tidy = tidyStatedPlaces(match[1]);
    if (tidy) return tidy;
  }
  return null;
}

/** Known geographic limit. Bare Remote stays Not specified. International is used only when the posting says so. */
export function geographyLabel(job: WorkModeInput): string {
  const raw = `${job.location || ""} ${job.remotePolicy || ""}`.replace(/\s+/g, " ").trim();
  const place = raw
    .replace(/\b(fully remote|remote-first|remote|hybrid|onsite|on-site|in-office|worldwide|world-wide|international|internationally|global)\b/gi, " ")
    .replace(/[()]/g, " ")
    .replace(/[-–—]+/g, " ")
    .replace(/[•·]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const restricted = explicitCountry(`${raw}\n${job.title || ""}\n${job.description || ""}`);
  const placeIsBareLimit = !place || /\bonly\b/i.test(place) || /^(worldwide|world-wide|global|international|us|u\.s\.|usa)$/i.test(place);
  if (restricted && placeIsBareLimit) return restricted;
  if (place) return place;
  const fromTitle = titleCountry(job.title || "");
  if (fromTitle) return fromTitle;
  const cities = statedRoleCities(job.description || "");
  if (cities) return cities;
  if (restricted) return restricted;
  const fromLocation = statedReach(raw);
  if (fromLocation) return fromLocation;
  const fromDescription = statedDescriptionReach((job.description || "").slice(0, 2500));
  if (fromDescription) return fromDescription;
  const mode = inferWorkMode(job);
  return mode === "Remote" || mode === "Hybrid" ? "Not specified" : "";
}

const STATE_NAME_TO_LABEL: Record<string, string> = {
  washington: "Washington",
  california: "California",
  "new york": "New York",
  "british columbia": "British Columbia",
  alberta: "Alberta",
  saskatchewan: "Saskatchewan",
  manitoba: "Manitoba",
  ontario: "Ontario",
};

function namedPlaces(text: string): string[] {
  const found: string[] = [];
  const lower = text.toLowerCase();
  for (const [name, label] of Object.entries(STATE_NAME_TO_LABEL)) {
    if (new RegExp(`\\b${name}\\b`, "i").test(lower) && !found.includes(label)) found.push(label);
  }
  return found;
}

/** Geographic limits the posting itself states. A bare country line is left unchanged. */
export function statedGeographicLimit(description: string | null | undefined): string {
  const text = (description || "").replace(/\s+/g, " ");
  const excluded = text.match(
    /\bnot accepting applications\b[^.]{0,80}\b(?:candidates based in|from candidates based in)\s+([^.]{3,80})/i,
  );
  if (excluded) {
    const places = namedPlaces(excluded[1]);
    if (places.length) return `excluding ${places.join(", ")}`;
  }
  const eligiblePatterns = [
    /\bmust be based in\s+([^.]{3,160})/gi,
    /\bopen to candidates located in\s+([^.]{3,160})/gi,
  ];
  for (const pattern of eligiblePatterns) {
    for (const match of text.matchAll(pattern)) {
      const places = namedPlaces(match[1]);
      if (places.length >= 2) return places.join(", ");
    }
  }
  return "";
}

function withGeographicLimit(place: string, job: WorkModeInput): string {
  const limit = statedGeographicLimit(job.description);
  if (!place || !limit) return place;
  if (place.toLowerCase().includes(limit.toLowerCase())) return place;
  return `${place} · ${limit}`;
}

/** Place beside the work-mode mark. The same catalog feeds the location filter. */
export function cardPlaceLabel(job: WorkModeInput): string {
  const location = job.location || "";
  const storedLimit = location.match(/\s·\s((?:excluding\s+).+|British Columbia.+)$/i);
  const allowed = location.match(/\b(\d+)\s+allowed states\b/i);
  const placeSource = storedLimit ? location.slice(0, storedLimit.index).trim() : location;
  const fromLocation = formatPlaceText(placeSource);
  const labeled = fromLocation && allowed
    ? `${fromLocation} · ${allowed[1]} allowed states`
    : fromLocation || "";
  if (labeled) {
    const withLimit = withGeographicLimit(labeled, job);
    if (withLimit !== labeled) return withLimit;
    if (storedLimit) return `${labeled} · ${storedLimit[1]}`;
    return labeled;
  }
  const geo = geographyLabel(job);
  if (!geo || geo === "Not specified") return "";
  return withGeographicLimit(formatPlaceText(geo) || geo, job);
}

/** Explicit Hybrid disagrees with the posting when the body states a different mode and never says hybrid. */
export function hybridPostingConflict(description: string | null | undefined): "hybrid_vs_onsite" | "hybrid_vs_remote_only" | "" {
  const text = description || "";
  if (/\bhybrid\b/i.test(text)) return "";
  if (/\b(fully on-?site|on-?site only|5 days (?:a|per) week in the office)\b/i.test(text)) return "hybrid_vs_onsite";
  if (/\b(fully remote|remote-only|100% remote)\b/i.test(text)) return "hybrid_vs_remote_only";
  return "";
}

/** Remote and Hybrid need a real cue. A city alone does not become Onsite. */
export function shownWorkMode(job: WorkModeInput): WorkMode | "" {
  if (occasionalOffice.test(`${job.title || ""}\n${job.description || ""}`)) return "Hybrid";
  const mode = inferWorkMode(job);
  if (mode === "Remote" || mode === "Hybrid" || mode === "Onsite") return mode;
  const place = `${job.location || ""} ${job.remotePolicy || ""}`;
  if (/\bhybrid\b/i.test(place)) return "Hybrid";
  if (/\bremote\b/i.test(place)) return "Remote";
  const stated = `${job.title || ""}\n${job.location || ""}\n${(job.description || "").slice(0, 5000)}`;
  if (/\bin-?person\b|\bonsite\b|\bon-site\b|\bon site\b|\bin-office\b|\bin office\b|\boffice-based\b/i.test(stated)) return "Onsite";
  return "";
}
