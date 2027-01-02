"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import type { Job } from "../types";
import { openBoardJob } from "../lib/boardJobOpen";
import { displayJobTitle } from "../lib/displayTitle";
import { jobCardFacts } from "./JobCardFacts";
import CompanyLogo from "./CompanyLogo";
import WorkModeMark from "./WorkModeMark";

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

function NotificationCard({
  job,
  unread,
  onOpen,
}: {
  job: Job;
  unread: boolean;
  onOpen: () => void;
}) {
  const facts = jobCardFacts(job);
  const title = displayJobTitle(job.title);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-start gap-2.5 rounded-xl border border-[#4A4568] bg-[#3C375A] px-3 py-2.5 text-left text-[#F4F1FA] hover:border-[#0F766E]"
    >
      <span className="relative mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <CompanyLogo
          name={job.company}
          logoUrl={job.logo}
          website={job.companyWebsite}
          className="h-full w-full"
          imageClassName="h-full w-full object-contain bg-white"
          fallbackClassName="text-[10px]"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {unread ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-label="Unread" /> : null}
          <span className="truncate text-xs font-medium text-[#C4BED4]">{job.company}</span>
        </span>
        <span className="mt-0.5 block text-sm font-semibold leading-5">{title}</span>
        <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-4 text-[#C4BED4]">
          {facts.mode ? <WorkModeMark mode={facts.mode} /> : null}
          {facts.place ? <span className="truncate">{facts.place}</span> : null}
        </span>
        {facts.pay ? <span className="mt-1 block text-sm font-semibold text-[#0F766E]">{facts.pay}</span> : null}
      </span>
      <span className="mt-2 shrink-0 text-lg leading-none text-[#C4BED4]" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

/** Signed-in alert bell. First click opens the notification panel. */
export default function AlertJobsBell({
  count,
  jobs,
  seenIds,
  onMarkRead,
  onMarkSeen,
  onClear,
}: {
  count: number;
  jobs: Job[] | null;
  seenIds: string[];
  onMarkRead?: (jobId: string) => void;
  onMarkSeen?: () => void;
  onClear?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const [phone, setPhone] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const seen = new Set(seenIds);
  const onMarkSeenRef = useRef(onMarkSeen);
  const onClearRef = useRef(onClear);
  onMarkSeenRef.current = onMarkSeen;
  onClearRef.current = onClear;

  const close = () => setOpen(false);
  const dismiss = () => {
    setOpen(false);
    setPresent(false);
  };
  const opened = useRef(false);
  const markSeenIfOpened = () => {
    if (!opened.current) return;
    onMarkSeenRef.current?.();
  };
  const closeAndMarkSeen = () => {
    markSeenIfOpened();
    close();
  };
  const closeAndMarkSeenRef = useRef(closeAndMarkSeen);
  closeAndMarkSeenRef.current = closeAndMarkSeen;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (open) {
      opened.current = true;
      setPresent(true);
      return;
    }
    if (!present) return;
    const timer = window.setTimeout(() => setPresent(false), 160);
    return () => window.clearTimeout(timer);
  }, [open, present]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      closeAndMarkSeenRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAndMarkSeenRef.current();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    if (phone) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, phone]);

  const openJob = (job: Job) => {
    onMarkRead?.(job.id);
    markSeenIfOpened();
    dismiss();
    openBoardJob(job.id, {
      pathname: pathname || "",
      search: window.location.search,
      push: (href) => router.push(href),
    });
  };

  const panel = present ? (
    <div
      ref={panelRef}
      id="job-notification-panel"
      role="dialog"
      aria-label="Job notifications"
      aria-modal={phone ? "true" : "false"}
      className={
        phone
          ? `cp-bell-sheet fixed inset-x-0 bottom-0 z-[120] flex max-h-[min(85dvh,40rem)] min-h-[14rem] flex-col rounded-t-2xl border border-[#4A4568] bg-[#353050] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-[#F4F1FA] shadow-2xl ${open ? "is-open" : "is-closed"}`
          : `cp-bell-panel absolute right-0 z-[120] mt-2 flex max-h-[min(32rem,calc(100vh-5rem))] w-[25.5rem] max-w-[calc(100vw-1.5rem)] flex-col rounded-xl border border-[#4A4568] bg-[#353050] text-sm text-[#F4F1FA] shadow-lg ${open ? "is-open" : "is-closed"}`
      }
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#4A4568] px-3 py-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5EEAD4]">Notifications</p>
        <button
          type="button"
          aria-label="Close"
          onClick={() => {
            onClearRef.current?.();
            dismiss();
          }}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none text-[#C4BED4] hover:bg-[#3C375A]"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {jobs == null ? (
          <p className="px-2 py-3 text-sm text-[#C4BED4]">Loading notifications.</p>
        ) : jobs.length === 0 ? (
          <p className="px-2 py-3 text-sm text-[#C4BED4]">No new roles for the alerts you have on.</p>
        ) : (
          <ul className="space-y-2">
            {jobs.map((job) => (
              <li key={job.id}>
                <NotificationCard job={job} unread={!seen.has(job.id)} onOpen={() => openJob(job)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  ) : null;

  return (
    <div className="relative" ref={rootRef} data-alert-bell="">
      <button
        type="button"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:bg-white/10"
        aria-label={count > 0 ? `${count} new jobs` : "Job notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={present ? "job-notification-panel" : undefined}
        onClick={() => {
          if (open) {
            closeAndMarkSeen();
            return;
          }
          setOpen(true);
        }}
      >
        <BellIcon />
        <Count value={count} />
      </button>
      {phone && present && typeof document !== "undefined"
        ? createPortal(
            <>
              <button
                type="button"
                aria-label="Close notifications"
                className={`fixed inset-0 z-[119] bg-slate-900/30 ${open ? "opacity-100" : "opacity-0"} transition-opacity duration-150`}
                onClick={closeAndMarkSeen}
              />
              {panel}
            </>,
            document.body,
          )
        : panel}
    </div>
  );
}
