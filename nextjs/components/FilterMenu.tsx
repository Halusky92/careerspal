"use client";

import { useState } from "react";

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
  if (options.length === 0) return null;
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 text-left text-sm"
      >
        <span className="min-w-0 truncate text-slate-900">{value || label}</span>
        <svg className={`h-3.5 w-3.5 shrink-0 text-slate-400 ${open ? "rotate-180" : ""}`} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div className="mt-1 rounded-lg border border-slate-100 py-1">
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              onClick={() => {
                onPick(option.label);
                setOpen(false);
              }}
              className={[
                "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-slate-50",
                value === option.label ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-900",
              ].join(" ")}
            >
              <span className={option.depth === 2 ? "pl-6" : option.depth === 1 ? "pl-3" : ""}>{option.label}</span>
              <span className="text-xs tabular-nums text-slate-400">{option.count}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
