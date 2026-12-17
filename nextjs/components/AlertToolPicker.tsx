import { POSTING_TOOLS, toggleTool } from "../lib/postingTools";

export default function AlertToolPicker({
  selected,
  onChange,
  label = "Tools on the role",
  matchAll = false,
  onMatchAllChange,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  label?: string;
  matchAll?: boolean;
  onMatchAllChange?: (next: boolean) => void;
}) {
  return (
    <div>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {POSTING_TOOLS.map((tool) => {
          const active = selected.some((item) => item.toLowerCase() === tool.toLowerCase());
          return (
            <button
              key={tool}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(toggleTool(selected, tool))}
              className={`h-8 rounded-full border px-3 text-xs font-medium ${
                active ? "border-[#0F766E] bg-[#0F766E] text-white" : "border-[#D5CDE3] bg-[#F8F7FC] text-[#231F33] hover:border-[#0F766E]"
              }`}
            >
              {tool}
            </button>
          );
        })}
      </div>
      {onMatchAllChange ? (
        <div className="mt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Advanced</p>
          <label className="mt-1 flex items-center gap-2 text-sm text-[#231F33]">
            <input
              type="checkbox"
              checked={matchAll}
              onChange={() => onMatchAllChange(!matchAll)}
              className="h-4 w-4 rounded border-[#D5CDE3] accent-[#0D9488]"
            />
            Match all selected tools
          </label>
          <p className="mt-1 text-xs leading-5 text-[#5F5A6B]">
            {matchAll ? "A role must list every tool you check." : "A role matches when it lists any tool you check."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
