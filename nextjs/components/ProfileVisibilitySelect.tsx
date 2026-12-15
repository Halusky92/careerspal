"use client";

import { useEffect, useRef, useState } from "react";

export type ProfileVisibility = "private" | "employers" | "link";

export const PROFILE_VISIBILITY_OPTIONS = [
  {
    id: "private" as const,
    title: "Only me",
    body: "Employers cannot view your profile.",
  },
  {
    id: "employers" as const,
    title: "Employers on CareersPal",
    body: "Signed-in employers can open your profile. You still apply on their job link.",
  },
  {
    id: "link" as const,
    title: "Anyone with my link",
    body: "Not listed. Only people you send the link to can open it.",
  },
] as const;

type Props = {
  value: ProfileVisibility;
  onChange: (next: ProfileVisibility) => void;
};

export default function ProfileVisibilitySelect({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const current = PROFILE_VISIBILITY_OPTIONS.find((opt) => opt.id === value) || PROFILE_VISIBILITY_OPTIONS[0];
  const others = PROFILE_VISIBILITY_OPTIONS.filter((opt) => opt.id !== value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full rounded-xl border border-[#0F766E] bg-[#F8F7FC] px-3 py-2.5 text-left"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#231F33]">{current.title}</div>
            <div className="mt-0.5 text-xs text-[#5F5A6B]">{current.body}</div>
          </div>
          <span className="mt-1 text-xs text-[#5F5A6B]">{open ? "▴" : "▾"}</span>
        </div>
      </button>
      {open ? (
        <div className="absolute z-20 mt-1 w-full rounded-xl border border-[#D5CDE3] bg-[#F1EEF7] p-1 shadow-lg">
          {others.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChange(opt.id);
                setOpen(false);
              }}
              className="w-full rounded-lg px-3 py-2.5 text-left hover:bg-[#F1EEF7]"
            >
              <div className="text-sm font-medium text-[#231F33]">{opt.title}</div>
              <div className="mt-0.5 text-xs text-[#5F5A6B]">{opt.body}</div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
