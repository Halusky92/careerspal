"use client";

import { CATEGORY_HUBS } from "../lib/categories";

export default function AlertCategoryPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const allOn = selected.includes("all") || selected.length >= CATEGORY_HUBS.length;

  const toggle = (slug: string) => {
    if (slug === "all") {
      onChange(["all"]);
      return;
    }
    const current = allOn ? [] : selected.filter((item) => item !== "all");
    const next = current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug];
    if (next.length === 0 || next.length >= CATEGORY_HUBS.length) onChange(["all"]);
    else onChange(next);
  };

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#706653]">Categories</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => toggle("all")}
          aria-pressed={allOn}
          className={[
            "h-8 px-3 rounded-full border text-xs font-medium",
            allOn
              ? "border-[#0F766E] bg-[#0F766E] text-white"
              : "border-[#D8CEB2] bg-[#FFFCF5] text-[#29243B] hover:border-[#0F766E]",
          ].join(" ")}
        >
          All
        </button>
        {CATEGORY_HUBS.map((hub) => {
          const on = !allOn && selected.includes(hub.slug);
          return (
            <button
              key={hub.slug}
              type="button"
              onClick={() => toggle(hub.slug)}
              aria-pressed={on}
              className={[
                "h-8 px-3 rounded-full border text-xs font-medium",
                on
                  ? "border-[#0F766E] bg-[#0F766E] text-white"
                  : "border-[#D8CEB2] bg-[#FFFCF5] text-[#29243B] hover:border-[#0F766E]",
              ].join(" ")}
            >
              {hub.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
