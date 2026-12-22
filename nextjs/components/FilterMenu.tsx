"use client";

import { useRef, useState } from "react";
import ChoiceMenu from "./ChoiceMenu";

export default function FilterMenu({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: { label: string; count: number; depth?: number }[];
  onPick: (label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  if (options.length === 0) return null;
  return (
    <div className="relative" ref={anchorRef}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border bg-[#F8F7FC] px-3 text-left text-sm ${value ? "cp-filter-set border-[#0D9488]" : "border-[#D5CDE3]"}`}
      >
        <span className={`min-w-0 truncate ${value ? "text-[#0F766E]" : "text-[#231F33]"}`}>{value || label}</span>
        <svg className={`h-3.5 w-3.5 shrink-0 text-[#5F5A6B] ${open ? "rotate-180" : ""}`} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <ChoiceMenu
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        maxHeight={224}
        className="rounded-lg border border-[#514A68] bg-[#302B46] py-1"
      >
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              onClick={() => {
                onPick(option.label);
                setOpen(false);
              }}
              className={[
                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-[#3D3755]",
                value === option.label ? "cp-choice-on bg-[#3D3755] font-medium text-[#E2DFEB]" : "text-[#E2DFEB]",
              ].join(" ")}
            >
              <span className={option.depth === 2 ? "pl-6" : option.depth === 1 ? "pl-3" : ""}>{option.label}</span>
              <span className="text-xs tabular-nums text-[#BDB7CD]">{option.count}</span>
            </button>
          ))}
      </ChoiceMenu>
    </div>
  );
}
