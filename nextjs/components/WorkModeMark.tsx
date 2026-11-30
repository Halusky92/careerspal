const KNOWN_SCHEDULE = new Set(["Full-time", "Part-time", "Contract", "Freelance", "Internship", "Temporary"]);

export function workModeMarkLabel(mode: string, type?: string | null) {
  if (mode !== "Remote" && mode !== "Hybrid" && mode !== "Onsite") return "";
  const schedule = type && KNOWN_SCHEDULE.has(type) ? type : "";
  return schedule ? `${mode} · ${schedule}` : mode;
}

export default function WorkModeMark({
  mode,
  type,
  className = "",
}: {
  mode: string;
  type?: string | null;
  className?: string;
}) {
  const label = workModeMarkLabel(mode, type);
  if (!label) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold leading-4 text-indigo-800 ${className}`}
    >
      {label}
    </span>
  );
}
