import type { Job } from "../types";
import { locationOptionsFromIds, placeIdsFromText, placeLabelMatches, type CatalogPlace } from "./placeCatalog";
import { geographyLabel } from "./workMode";

type PlaceJob = Pick<Job, "location" | "remotePolicy"> & {
  description?: string | null;
  title?: string | null;
};

export type PlaceOption = CatalogPlace;

const WORK_MODE_LABELS: Record<string, "Remote" | "Hybrid" | "Onsite"> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "Onsite",
  "on-site": "Onsite",
};

function placeParts(job: PlaceJob) {
  const geo = geographyLabel(job);
  return [job.location || "", job.remotePolicy || "", geo && geo !== "Not specified" ? geo : ""];
}

type RankedPlace = {
  location?: string | null;
  remotePolicy?: string | null;
  remote_policy?: string | null;
  description?: string | null;
  title?: string | null;
};

/** True when the listing names the United States, including a city or state there. */
export function jobListsUnitedStates(job: RankedPlace): boolean {
  const remotePolicy = job.remotePolicy || job.remote_policy || "";
  return placesOnJob({
    location: job.location || "",
    remotePolicy,
    description: job.description,
    title: job.title,
  }).has("us");
}

/** Keeps the current order inside each group, and puts United States roles first. */
export function preferUnitedStates<T extends RankedPlace>(jobs: T[]): T[] {
  const us: T[] = [];
  const rest: T[] = [];
  for (const job of jobs) {
    if (jobListsUnitedStates(job)) us.push(job);
    else rest.push(job);
  }
  if (us.length === 0 || rest.length === 0) return jobs;
  return [...us, ...rest];
}

export function placesOnJob(job: PlaceJob): Set<string> {
  const ids = new Set<string>();
  for (const part of placeParts(job)) {
    for (const id of placeIdsFromText(part)) ids.add(id);
  }
  return ids;
}

export function jobMatchesLocationQuery(job: PlaceJob, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  const ids = placesOnJob(job);
  if (placeLabelMatches(ids, q)) return true;
  return placeParts(job).join(" ").toLowerCase().includes(q.toLowerCase());
}

/** A place menu must not offer a work mode. Remote, Hybrid, and Onsite are a separate filter. */
export function workModeFromPlaceLabel(value: string): "Remote" | "Hybrid" | "Onsite" | null {
  return WORK_MODE_LABELS[value.trim().toLowerCase()] || null;
}

export function locationFilterOptions(jobs: PlaceJob[]): PlaceOption[] {
  const present = new Set<string>();
  for (const job of jobs) {
    for (const id of placesOnJob(job)) present.add(id);
  }
  return locationOptionsFromIds(present);
}

export function locationLabelsForJobs(jobs: PlaceJob[]): string[] {
  return locationFilterOptions(jobs).map((item) => item.label);
}

/** Visible place-filter label. The stored selection is left as it is. */
export function locationSelectionLabel(places: string[]): string {
  if (places.length === 0) return "Location";
  if (places.length === 1) return places[0];
  return `${places[0]} + ${places.length - 1}`;
}

export function locationFacet(jobs: PlaceJob[]): { options: PlaceOption[]; counts: Record<string, number> } {
  const grouped = jobs.map((job) => placesOnJob(job));
  const present = new Set<string>();
  for (const ids of grouped) {
    for (const id of ids) present.add(id);
  }
  const options = locationOptionsFromIds(present);
  const counts: Record<string, number> = {};
  for (const option of options) {
    counts[option.label] = grouped.filter((ids) => placeLabelMatches(ids, option.label)).length;
  }
  return { options, counts };
}
