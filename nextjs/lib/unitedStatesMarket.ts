/**
 * United States market matching for salary and country hubs.
 * Place rules first. A remote listing also counts when the posting names the
 * United States and no other country.
 */

import { jobListsUnitedStates, jobMatchesLocationQuery, placesOnJob } from "./locationFilter";
import { countryIdsNamedIn } from "./placeCatalog";
import { inferWorkMode } from "./workMode";

export type UnitedStatesMarketJob = {
  title?: string | null;
  location?: string | null;
  remotePolicy?: string | null;
  description?: string | null;
};

export function jobIsUnitedStatesMarket(job: UnitedStatesMarketJob): boolean {
  if (jobListsUnitedStates(job) || jobMatchesLocationQuery(job, "United States")) return true;
  if (inferWorkMode(job) !== "Remote") return false;
  // A listing that already names another place is not a United States role.
  if ([...placesOnJob(job)].some((id) => id !== "us")) return false;
  const text = `${job.description || ""}`;
  if (!/\b(united states|u\.s\.a?|usa)\b/i.test(text) && !/\bU\.S\.\b/.test(text)) return false;
  const countries = countryIdsNamedIn(text);
  return countries.length === 1 && countries[0] === "us";
}
