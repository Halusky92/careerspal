import { POSTING_TOOLS, toggleTool } from "../lib/postingTools";

export default function AlertToolPicker({
  selected,
  onChange,
  label = "Tools on the role",
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  label?: string;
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
    </div>
  );
}
