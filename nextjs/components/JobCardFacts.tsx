import type { Job } from "../types";
import { formatJobSalary } from "../lib/formatSalary";
import { publicPostedLabel } from "../lib/formatPosted";
import { cardPlaceLabel, shownWorkMode } from "../lib/workMode";
import WorkModeMark from "./WorkModeMark";

const KNOWN_ROLE_TYPE = new Set(["Full-time", "Part-time", "Contract", "Freelance", "Internship", "Temporary"]);

export function jobCardFacts(job: Job) {
  const mode = shownWorkMode(job);
  const roleType = KNOWN_ROLE_TYPE.has((job.type || "").trim()) ? (job.type || "").trim() : "";
  const place = cardPlaceLabel(job);
  const salary = formatJobSalary(job);
  const pay = salary && salary !== "Salary listed" ? salary : "";
  const posted = publicPostedLabel(job.timestamp, job.postedAt);
  return { mode, roleType, place, pay, posted };
}

/** The same fact line on the homepage and on /jobs. Missing facts stay off the card. */
export default function JobCardFacts({ job, compact = false }: { job: Job; compact?: boolean }) {
  const facts = jobCardFacts(job);
  if (!facts.mode && !facts.roleType && !facts.place && !facts.pay && !facts.posted) return null;
  return (
    <p className={`mt-0.5 flex min-w-0 items-center gap-x-1.5 overflow-hidden ${compact ? "text-xs leading-4" : "text-sm leading-5"}`}>
      {facts.mode ? <WorkModeMark mode={facts.mode} className="px-1.5 py-px text-[10px]" /> : null}
      {facts.roleType ? <span className="shrink-0 text-slate-600">{facts.roleType}</span> : null}
      {facts.place ? <span className="min-w-0 truncate text-slate-600">{facts.place}</span> : null}
      {facts.pay ? <span className="shrink-0 font-semibold text-teal-700">{facts.pay}</span> : null}
      {facts.posted ? <span className="shrink-0 text-slate-400">{facts.posted}</span> : null}
    </p>
  );
}
