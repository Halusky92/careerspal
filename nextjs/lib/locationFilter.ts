import type { Job } from "../types";
import { cityPlaceCountryLabel, locationOptionsFromIds, parsePlaceText, placeIdsFromText, placeLabelMatches, type CatalogPlace, type ParsedPlace } from "./placeCatalog";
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

let placesOnJobCalls = 0;

/** How many listings `placesOnJob` has parsed. Tests use this to check the city list is not rebuilt per city. */
export function placesOnJobCallCount(): number {
  return placesOnJobCalls;
}

export function resetPlacesOnJobCallCount() {
  placesOnJobCalls = 0;
}

export function placesOnJob(job: PlaceJob): Set<string> {
  placesOnJobCalls += 1;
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

export type OnboardPlaceOption = PlaceOption & { country?: string; state?: string; count: number };

type JobPlaces = {
  ids: Set<string>;
  cityParse: ParsedPlace;
};

function jobPlaces(job: PlaceJob): JobPlaces {
  return {
    ids: placesOnJob(job),
    cityParse: parsePlaceText([job.location || "", job.remotePolicy || ""].filter(Boolean).join(" ")),
  };
}

function cityStateFromPlaces(jobs: JobPlaces[], cityId: string): string {
  const states = new Set<string>();
  for (const job of jobs) {
    if (!job.ids.has(cityId)) continue;
    if (!job.cityParse.cities.some((city) => city.id === cityId)) continue;
    if (job.cityParse.states.length === 1) states.add(job.cityParse.states[0]);
  }
  return states.size === 1 ? [...states][0] : "";
}

/** Onboard location rows. Duplicate city names stay as separate choices. */
export function onboardLocationFacet(jobs: PlaceJob[]): OnboardPlaceOption[] {
  const grouped = jobs.map((job) => jobPlaces(job));
  const present = new Set<string>();
  for (const item of grouped) {
    for (const id of item.ids) present.add(id);
  }
  return locationOptionsFromIds(present, { keepDuplicateCityLabels: true })
    .map((option) => {
      const count =
        option.kind === "city"
          ? grouped.filter((item) => item.ids.has(option.id)).length
          : grouped.filter((item) => placeLabelMatches(item.ids, option.label)).length;
      if (option.kind !== "city") return { ...option, count };
      return {
        ...option,
        count,
        country: cityPlaceCountryLabel(option.id),
        state: cityStateFromPlaces(grouped, option.id),
      };
    })
    .filter((option) => option.count > 0);
}
