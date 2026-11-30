import { DISCOVERY_DOMAINS } from "./jobfirst";

/** Seven mornings, 1–7 December 2026, Europe/Bratislava. */
export const TRIAL_START = "2026-12-01";
export const TRIAL_END = "2026-12-07";
export const TRIAL_DAILY_SEARCHES = 18;

const ATS = ["ashby", "greenhouse", "lever"] as const;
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
};

const FAMILIES: Array<{ id: string; synonyms: readonly string[] }> = [
  {
    id: "revops",
    synonyms: [
      "RevOps",
      "Revenue Operations",
      "GTM Operations",
      "Revenue Systems",
      "Sales Operations",
      "Deal Desk",
      "GTM Systems",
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
  const day = bratislavaDate(now);
  return day >= TRIAL_START && day <= TRIAL_END;
}

function dayNumber(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function splitTrialQuery(query: string): { query: string; domains: readonly string[] } {
  const match = query.match(/^ats:(ashby|greenhouse|lever)\s+(.+)$/);
  if (!match) return { query, domains: DISCOVERY_DOMAINS };
  return { query: match[2].trim(), domains: TRIAL_ATS_DOMAINS[match[1] as TrialAts] };
}

/** Eighteen searches: Ashby first and without a country, nine US, three Canada or UK. */
export function planDiscoveryTrial(now: Date) {
  const day = dayNumber(bratislavaDate(now)) - dayNumber(TRIAL_START);
  const mode = day % 2 === 0 ? "remote" : "hybrid";
  const us = day % 2 === 0 ? "United States" : "USA";
  const other = day % 2 === 0 ? "Canada" : "United Kingdom";
  const groups: Array<{ id: string; phrases: string[] }> = [];

  for (const family of FAMILIES) {
    const synonym = family.synonyms[Math.abs(day) % family.synonyms.length];
    groups.push({ id: `${family.id}-ashby`, phrases: [`ats:ashby ${synonym} ${mode}`] });
  }
  for (const family of FAMILIES) {
    const synonym = family.synonyms[Math.abs(day) % family.synonyms.length];
    groups.push({ id: `${family.id}-greenhouse`, phrases: [`ats:greenhouse ${synonym} ${mode} ${us}`] });
  }
  FAMILIES.forEach((family, index) => {
    const synonym = family.synonyms[Math.abs(day) % family.synonyms.length];
    const place = (index + day) % 2 === 0 ? us : other;
    groups.push({ id: `${family.id}-lever`, phrases: [`ats:lever ${synonym} ${mode} ${place}`] });
  });
  return groups;
}
