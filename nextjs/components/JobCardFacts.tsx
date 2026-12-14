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

/** Work mode, role type, and place. Pay and the posted time are rendered by the card. */
export default function JobCardFacts({ job, compact = false }: { job: Job; compact?: boolean }) {
  const facts = jobCardFacts(job);
  if (!facts.mode && !facts.roleType && !facts.place) return null;
  const text = compact ? "text-xs leading-4" : "text-sm leading-5";
  return (
    <div className={`mt-0.5 min-w-0 ${text}`}>
      {facts.mode || facts.roleType ? (
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {facts.mode ? <WorkModeMark mode={facts.mode} className="px-1.5 py-px text-[10px]" /> : null}
          {facts.roleType ? <span className="text-slate-600">{facts.roleType}</span> : null}
        </p>
      ) : null}
      {facts.place ? <p className="text-slate-600">{facts.place}</p> : null}
    </div>
  );
}
