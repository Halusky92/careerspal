import { DISCOVERY_DOMAINS } from "./jobfirst";

/** Starts 1 December 2026. It stays on until the trial is reviewed by hand. */
export const TRIAL_START = "2026-12-01";
/** US is the majority. Europe stays smaller. SmartRecruiters and Workable each get a wider daily slice. */
export const TRIAL_DAILY_SEARCHES = 29;
/** Qualifying boards published in the same discovery run, after the nightly refresh. */
export const SAME_DAY_PUBLISH_CAP = 12;

const ATS = ["ashby", "greenhouse", "lever", "smartrecruiters", "workable"] as const;
type TrialAts = (typeof ATS)[number];

export const TRIAL_ATS_DOMAINS: Record<TrialAts, readonly string[]> = {
  ashby: ["jobs.ashbyhq.com"],
  greenhouse: [
    "boards.greenhouse.io",
    "boards.eu.greenhouse.io",
    "job-boards.greenhouse.io",
    "job-boards.eu.greenhouse.io",
  ],
  lever: ["jobs.lever.co"],
  smartrecruiters: ["jobs.smartrecruiters.com"],
  workable: ["apply.workable.com"],
};

const FAMILIES: Array<{ id: string; synonyms: readonly string[] }> = [
  {
    id: "revops",
    synonyms: [
      "RevOps",
      "Revenue Operations",
      "GTM Operations",
      "Sales Operations",
      "Deal Desk",
    ],
  },
  { id: "bizops", synonyms: ["Business Operations", "Strategy and Operations"] },
  { id: "systems", synonyms: ["Business Systems", "Systems Analyst"] },
  { id: "automation", synonyms: ["Workflow Automation", "Marketing Operations"] },
  { id: "product-ops", synonyms: ["Product Operations", "Product Ops"] },
  { id: "chief-of-staff", synonyms: ["Chief of Staff"] },
];

export function bratislavaDate(now: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bratislava",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function discoveryTrialActive(now: Date) {
  return bratislavaDate(now) >= TRIAL_START;
}

function dayNumber(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function splitTrialQuery(query: string): { query: string; domains: readonly string[] } {
  const match = query.match(/^ats:(ashby|greenhouse|lever|smartrecruiters|workable)\s+(.+)$/);
  if (!match) return { query, domains: DISCOVERY_DOMAINS };
  return { query: match[2].trim(), domains: TRIAL_ATS_DOMAINS[match[1] as TrialAts] };
}

const EUROPE_PLACES = ["Europe", "United Kingdom", "Germany", "Netherlands", "Ireland"] as const;

function familyAt(offset: number) {
  return FAMILIES[Math.abs(offset) % FAMILIES.length];
}

/**
 * Twenty-nine searches. Twenty-three stay on the United States.
 * Four cover Europe. Two stay on Canada or the UK.
 * 29 x 31 stays under the monthly cap of 900.
 */
export function planDiscoveryTrial(now: Date) {
  const day = dayNumber(bratislavaDate(now)) - dayNumber(TRIAL_START);
  const mode = day % 2 === 0 ? "remote" : "hybrid";
  const us = day % 2 === 0 ? "United States" : "USA";
  const other = day % 2 === 0 ? "Canada" : "United Kingdom";
  const europe = EUROPE_PLACES[Math.abs(day) % EUROPE_PLACES.length];
  const groups: Array<{ id: string; phrases: string[] }> = [];
  const synonymFor = (family: (typeof FAMILIES)[number]) => family.synonyms[Math.abs(day) % family.synonyms.length];

  for (const family of FAMILIES) {
    groups.push({ id: `${family.id}-ashby`, phrases: [`ats:ashby ${synonymFor(family)} ${mode} ${us}`] });
  }
  for (const family of FAMILIES) {
    groups.push({ id: `${family.id}-greenhouse`, phrases: [`ats:greenhouse ${synonymFor(family)} ${mode} ${us}`] });
  }
  FAMILIES.forEach((family, index) => {
    const place = index < 4 ? us : other;
    groups.push({ id: `${family.id}-lever`, phrases: [`ats:lever ${synonymFor(family)} ${mode} ${place}`] });
  });
  for (const offset of [0, 1]) {
    const family = familyAt(day + offset);
    groups.push({ id: `${family.id}-greenhouse-europe`, phrases: [`ats:greenhouse ${synonymFor(family)} ${mode} ${europe}`] });
  }
  for (const offset of [2, 3]) {
    const family = familyAt(day + offset);
    groups.push({ id: `${family.id}-lever-europe`, phrases: [`ats:lever ${synonymFor(family)} ${mode} ${europe}`] });
  }
  for (const offset of [4, 5]) {
    const family = familyAt(day + offset);
    groups.push({
      id: `${family.id}-smartrecruiters`,
      phrases: [`ats:smartrecruiters ${synonymFor(family)} ${mode} ${us}`],
    });
  }
  for (const offset of [0, 2, 4]) {
    const family = familyAt(day + offset);
    groups.push({ id: `${family.id}-workable`, phrases: [`ats:workable ${synonymFor(family)} ${mode} ${us}`] });
  }
  for (const offset of [1, 3]) {
    const family = familyAt(day + offset);
    groups.push({
      id: `${family.id}-smartrecruiters`,
      phrases: [`ats:smartrecruiters ${synonymFor(family)} ${mode} ${us}`],
    });
  }
  return groups;
}
