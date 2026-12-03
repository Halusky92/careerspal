"use client";

import { CATEGORY_HUBS } from "../lib/categories";

export function categoryChipClass(active: boolean) {
  return [
    "cp-hit relative inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium",
    active
      ? "border-indigo-300 bg-indigo-50 text-indigo-800"
      : "border-slate-300 bg-white text-slate-800 hover:border-slate-900",
  ].join(" ");
}

export default function CategoryChips({
  active,
  onSelect,
  align = "center",
}: {
  /** Hub slug, comma-separated hub slugs, or "all" for All jobs. */
  active: string;
  onSelect: (slug: string) => void;
  align?: "center" | "start";
}) {
  return (
    <div
      className={[
        "flex flex-wrap items-center gap-x-1.5 gap-y-3",
        align === "center" ? "justify-center" : "justify-start",
      ].join(" ")}
      role="group"
      aria-label="Categories"
    >
      {CATEGORY_HUBS.map((hub) => {
        const on = active.split(",").some((slug) => slug.trim() === hub.slug);
        return (
          <button
            key={hub.slug}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(hub.slug)}
            className={categoryChipClass(on)}
          >
            {hub.label}
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={active === "all"}
        onClick={() => onSelect("all")}
        className={categoryChipClass(active === "all")}
      >
        All jobs
      </button>
    </div>
  );
}
