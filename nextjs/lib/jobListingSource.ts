import { isSourcedJobOrigin } from "./sourcing/origin";

const SOURCE_LABEL: Record<string, string> = {
  ashby: "Ashby",
  greenhouse: "Greenhouse",
  lever: "Lever",
  smartrecruiters: "SmartRecruiters",
  sourced: "Company careers page",
  employer: "Posted on CareersPal",
};

/** Public source label. Unknown or empty origins stay hidden. */
export function jobListingSourceLabel(origin?: string | null): string | null {
  const value = (origin || "").trim().toLowerCase();
  if (!value) return null;
  if (SOURCE_LABEL[value]) return SOURCE_LABEL[value];
  if (isSourcedJobOrigin(value)) return SOURCE_LABEL.sourced;
  return null;
}
