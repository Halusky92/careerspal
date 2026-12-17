import { preferUnitedStates } from "../locationFilter";

type LocatedJob = {
  id?: string;
  location?: string | null;
  remotePolicy?: string | null;
  remote_policy?: string | null;
};

/** Anywhere keeps every location. United States roles lead that list. A chosen region stays in its own order. */
export function jobsForOpenAlerts<T extends LocatedJob>(anywhere: T[], placed: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  const push = (job: T) => {
    const id = job.id || "";
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    out.push(job);
  };
  for (const job of preferUnitedStates(anywhere)) push(job);
  for (const job of placed) push(job);
  return out;
}

export function jobsForDigest<T>(matched: T[], live: T[], trial: boolean, limit = 8): T[] {
  if (matched.length) return matched.slice(0, limit);
  if (trial && live.length) return live.slice(0, limit);
  return [];
}
