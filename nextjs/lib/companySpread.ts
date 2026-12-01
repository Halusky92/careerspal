type Spreadable = {
  id: string;
  company?: string | null;
  companyId?: string | null;
};

export function companySpreadKey(job: Spreadable) {
  const id = (job.companyId || "").trim();
  if (id) return `id:${id}`;
  const name = (job.company || "").trim().toLowerCase();
  return name ? `name:${name}` : `job:${job.id}`;
}

/** Keeps the current order, but a company's later roles wait until each company has been shown once. */
export function spreadCompanies<T extends Spreadable>(jobs: T[]): T[] {
  const seen = new Map<string, number>();
  const tagged = jobs.map((job, order) => {
    const key = companySpreadKey(job);
    const pass = seen.get(key) ?? 0;
    seen.set(key, pass + 1);
    return { job, pass, order };
  });
  tagged.sort((a, b) => a.pass - b.pass || a.order - b.order);
  return tagged.map((item) => item.job);
}
