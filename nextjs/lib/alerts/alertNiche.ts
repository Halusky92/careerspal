import { isOnNicheJob } from "../nicheScope";
import {
  enterpriseApplicationsTitleNeedsPosting,
  gtmEngineerTitleNeedsPosting,
} from "../nicheScope";

export type AlertNicheJob = {
  id: string;
  title?: string | null;
  category?: string | null;
  description?: string | null;
};

/** Inbox and digest use the same posting check. A GTM Engineer title needs the body. */
export function alertJobIsOnNiche(job: AlertNicheJob): boolean {
  return isOnNicheJob(job);
}

export function alertJobNeedsPosting(job: Pick<AlertNicheJob, "title" | "description">): boolean {
  if ((job.description || "").trim()) return false;
  return gtmEngineerTitleNeedsPosting(job.title) || enterpriseApplicationsTitleNeedsPosting(job.title);
}

type DescriptionClient = {
  from: (table: "jobs") => {
    select: (columns: string) => unknown;
  };
};

type DescriptionQuery = {
  in: (
    column: string,
    values: string[],
  ) => PromiseLike<{ data: Array<{ id?: string; description?: string | null }> | null; error: { message?: string } | null }>;
};

/** Loads posting bodies only for titles whose niche check needs them. */
export async function withAlertJobDescriptions<T extends AlertNicheJob>(
  db: DescriptionClient,
  jobs: T[],
): Promise<{ ok: true; jobs: T[] } | { ok: false; error: string }> {
  const missing = jobs.filter(alertJobNeedsPosting).map((job) => job.id);
  if (missing.length === 0) return { ok: true, jobs };
  const descriptions = new Map<string, string>();
  for (let index = 0; index < missing.length; index += 100) {
    const chunk = missing.slice(index, index + 100);
    const { data, error } = await (db.from("jobs").select("id,description") as DescriptionQuery).in("id", chunk);
    if (error) return { ok: false, error: error.message || "Failed to load jobs." };
    for (const row of data || []) {
      const id = String(row.id || "").trim();
      if (id) descriptions.set(id, String(row.description || ""));
    }
  }
  return {
    ok: true,
    jobs: jobs.map((job) => (descriptions.has(job.id) ? { ...job, description: descriptions.get(job.id) || "" } : job)),
  };
}
