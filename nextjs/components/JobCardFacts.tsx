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

/** The same facts on the homepage and on /jobs. Pay sits on its own line so a long place cannot hide it. */
export default function JobCardFacts({ job, compact = false }: { job: Job; compact?: boolean }) {
  const facts = jobCardFacts(job);
  const hasPlace = Boolean(facts.mode || facts.roleType || facts.place);
  const hasPay = Boolean(facts.pay || facts.posted);
  if (!hasPlace && !hasPay) return null;
  const text = compact ? "text-xs leading-4" : "text-sm leading-5";
  return (
    <div className={`mt-0.5 min-w-0 ${text}`}>
      {hasPlace ? (
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {facts.mode ? <WorkModeMark mode={facts.mode} className="px-1.5 py-px text-[10px]" /> : null}
          {facts.roleType ? <span className="text-slate-600">{facts.roleType}</span> : null}
          {facts.place ? <span className="text-slate-600">{facts.place}</span> : null}
        </p>
      ) : null}
      {hasPay ? (
        <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5">
          {facts.pay ? <span className="font-semibold text-teal-700">{facts.pay}</span> : null}
          {facts.posted ? <span className="text-slate-400">{facts.posted}</span> : null}
        </p>
      ) : null}
    </div>
  );
}
