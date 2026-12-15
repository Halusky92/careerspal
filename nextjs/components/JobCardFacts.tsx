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

/** Work-mode pill, location, and role type on one line. Pay and the posted time are rendered by the card. */
export default function JobCardFacts({ job, compact = false }: { job: Job; compact?: boolean }) {
  const facts = jobCardFacts(job);
  if (!facts.mode && !facts.roleType && !facts.place) return null;
  const text = compact ? "text-xs leading-4" : "text-sm leading-5";
  const placeLine = [facts.place, facts.roleType].filter(Boolean).join(" · ");
  return (
    <div className={`mt-2 min-w-0 ${text}`}>
      <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {facts.mode ? <WorkModeMark mode={facts.mode} className="px-2 py-0.5 text-[11px]" /> : null}
        {placeLine ? <span className="text-[#706653]">{[facts.place, facts.roleType].filter(Boolean).join(" · ")}</span> : null}
      </p>
    </div>
  );
}
