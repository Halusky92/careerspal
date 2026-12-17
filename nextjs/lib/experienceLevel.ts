/** One experience level per title. A role word wins over an adjective, so a Senior Manager is a Manager. */

export const EXPERIENCE_LEVELS = ["junior", "mid", "senior", "lead", "manager", "director"] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
export type ExperienceFilter = "any" | ExperienceLevel;
export type ExperienceCounts = Record<ExperienceLevel, number>;

export const EXPERIENCE_LABEL: Record<ExperienceLevel, string> = {
  junior: "Junior",
  mid: "Mid",
  senior: "Senior level",
  lead: "Lead",
  manager: "Manager",
  director: "Director",
};

export function emptyExperienceCounts(): ExperienceCounts {
  return { junior: 0, mid: 0, senior: 0, lead: 0, manager: 0, director: 0 };
}

export function isExperienceLevel(value: string): value is ExperienceLevel {
  return (EXPERIENCE_LEVELS as readonly string[]).includes(value);
}

const DIRECTOR = /\bdirectors?\b/i;
const MANAGER = /\bmanagers?\b/i;
/** VP stays in Lead. CXO is not a level. */
const LEAD = /\b(?:lead|head|principal|staff|vp|vice president)\b/i;
const SENIOR = /\b(?:senior|sr\.?)\b/i;
/** Associate and Analyst are not a level by themselves. A title has to say junior, intern, or apprentice. */
const JUNIOR = /\b(?:junior|jr\.?|interns?|internships?|apprentices?)\b/i;
const MID_EXPLICIT = /\b(?:mid[\s-]?level|intermediate)\b/i;
const MID_ROLE = /\b(?:analysts?|specialists?|coordinators?|engineers?)\b/i;

export function inferExperienceLevel(title: string): ExperienceLevel | "unknown" {
  const text = title || "";
  if (DIRECTOR.test(text)) return "director";
  if (MANAGER.test(text)) return "manager";
  if (LEAD.test(text)) return "lead";
  if (SENIOR.test(text)) return "senior";
  if (JUNIOR.test(text)) return "junior";
  if (MID_EXPLICIT.test(text)) return "mid";
  if (MID_ROLE.test(text)) return "mid";
  return "unknown";
}

/** The title decides. A stored tag, even "junior" on a Senior Director, does not override it. */
export function experienceLevelOf(job: { title?: string | null; tags?: string[] | null; seniority?: string | null }): ExperienceLevel | "unknown" {
  return inferExperienceLevel(job.title || "");
}
