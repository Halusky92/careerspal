"use client";

import { useState } from "react";

const HEART_PATH =
  "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z";

export default function SaveRoleButton({
  isSaved,
  onToggle,
  className = "",
  iconClassName = "h-5 w-5",
  frameClassName = "",
  noun = "role",
}: {
  isSaved: boolean;
  onToggle: () => void;
  className?: string;
  iconClassName?: string;
  frameClassName?: string;
  noun?: "role" | "company";
}) {
  const [note, setNote] = useState("");
  const [pulse, setPulse] = useState(0);
  const thing = noun === "company" ? "company" : "role";
  const plural = noun === "company" ? "companies" : "roles";
  const label = isSaved ? `Unsave this ${thing}` : `Save this ${thing}`;

  return (
    <span className={["relative inline-flex", frameClassName].filter(Boolean).join(" ")}>
      <button
        type="button"
        title={isSaved ? "Saved. Click to remove it." : `Save this ${thing}`}
        aria-label={label}
        aria-pressed={isSaved}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
          setNote(isSaved ? `Removed from saved ${plural}` : "Saved");
          setPulse((value) => value + 1);
        }}
        className={[
          "cp-hit relative inline-flex items-center justify-center bg-transparent transition-colors",
          isSaved ? "text-red-700" : "text-slate-600 hover:text-red-700",
          className,
        ].join(" ")}
      >
        <svg
          key={pulse}
          className={[iconClassName, pulse ? "cp-save-pop" : ""].filter(Boolean).join(" ")}
          fill={isSaved ? "currentColor" : "none"}
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={HEART_PATH} />
        </svg>
      </button>
      <span className="sr-only" aria-live="polite">
        {note}
      </span>
    </span>
  );
}
