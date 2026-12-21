"use client";

import { useEffect, useRef, useState } from "react";
import type { Job } from "../types";
import NewJobsTable from "./NewJobsTable";

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

function Count({ value }: { value: number }) {
  if (value < 1) return null;
  return (
    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold leading-none text-white">
      {value > 9 ? "9+" : value}
    </span>
  );
}

/** Signed-in alert bell. The menu has one item. That item opens the new-jobs table. */
export default function AlertJobsBell({
  count,
  jobs,
  onActive,
  onReveal,
}: {
  count: number;
  jobs: Job[] | null;
  onActive?: (active: boolean) => void;
  onReveal?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [table, setTable] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const onActiveRef = useRef(onActive);
  onActiveRef.current = onActive;
  const itemLabel = count > 0 ? `See new jobs (${count})` : "See new jobs";

  const close = () => {
    setOpen(false);
    setTable(false);
    onActiveRef.current?.(false);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef} data-alert-bell="">
      <button
        type="button"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:bg-white/10"
        aria-label={count > 0 ? `${count} new jobs` : "New jobs"}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={table ? "new-jobs-table" : undefined}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          setOpen(true);
          onActive?.(true);
        }}
      >
        <BellIcon />
        <Count value={count} />
      </button>
      {open && !table ? (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-[#4A4568] bg-[#353050] p-1 text-sm text-[#F4F1FA] shadow-lg">
          <button
            type="button"
            role="menuitem"
            className="block w-full rounded-lg px-3 py-2 text-left text-[#F4F1FA] hover:bg-[#3C375A]"
            onClick={() => {
              onReveal?.();
              setTable(true);
            }}
          >
            {itemLabel}
          </button>
        </div>
      ) : null}
      {open && table ? <NewJobsTable jobs={jobs} onClose={close} /> : null}
    </div>
  );
}
