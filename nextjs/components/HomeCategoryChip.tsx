"use client";

import { createContext, useContext, type ReactNode } from "react";

type HomeBoardFilter = {
  category: string;
  openCategory: (slug: string) => void;
};

const HomeBoardFilterContext = createContext<HomeBoardFilter>({
  category: "All Roles",
  openCategory: () => {},
});

export function HomeBoardFilterProvider({
  category,
  openCategory,
  children,
}: HomeBoardFilter & { children: ReactNode }) {
  return <HomeBoardFilterContext.Provider value={{ category, openCategory }}>{children}</HomeBoardFilterContext.Provider>;
}

const chipClass =
  "cp-chip-glow flex h-full min-h-10 w-full items-center rounded-lg border px-3 py-2 text-left text-sm font-medium leading-5 text-[#231F33]";

/** Filters the roles already on the homepage. It does not open another page. */
export function HomeCategoryChip({ slug, label }: { slug: string; label: string }) {
  const { category, openCategory } = useContext(HomeBoardFilterContext);
  const selected = category === slug;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        openCategory(slug);
        document.getElementById("home-board")?.scrollIntoView({ block: "start" });
      }}
      className={`${chipClass} ${selected ? "border-[#0D9488] bg-[#F1EEF7]" : "border-[#D5CDE3] bg-[#E9E5F0] hover:bg-[#F1EEF7]"}`}
    >
      {label}
    </button>
  );
}
