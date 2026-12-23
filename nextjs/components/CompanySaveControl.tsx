"use client";

import { useSavedCompanies } from "./SaveCompanyButton";

const HEART_PATH =
  "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z";

export default function CompanySaveControl({
  slug,
  name,
  className = "",
}: {
  slug: string;
  name?: string;
  className?: string;
}) {
  const saved = useSavedCompanies();
  const on = saved.isSaved(slug);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Unsave this company" : "Save this company"}
      onClick={() => saved.toggle(slug, name)}
      className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-2.5 text-sm font-medium text-[#231F33] hover:border-[#0F766E] ${className}`.trim()}
    >
      <svg
        viewBox="0 0 24 24"
        className={`h-4 w-4 ${on ? "fill-rose-500 text-rose-500" : "fill-none text-[#5F5A6B]"}`}
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d={HEART_PATH} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {on ? "Saved" : "Save company"}
    </button>
  );
}
