"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Compass from "./Compass";
import { jobsNavWait, subscribeJobsNavWait } from "../lib/jobsNavWait";

/**
 * Shown only while the cached board has not arrived.
 * The compass stays centered. The empty-result card is not part of this wait.
 */
export default function JobsBoardPending() {
  const wait = useSyncExternalStore(subscribeJobsNavWait, jobsNavWait, jobsNavWait);
  const [fallback, setFallback] = useState<2 | 1>(2);
  useEffect(() => {
    const id = window.setTimeout(() => setFallback(1), 1000);
    return () => window.clearTimeout(id);
  }, []);
  const seconds = wait.pending ? wait.seconds : fallback;

  return (
    <section className="cp-jobs-board cp-dark-board flex min-h-[calc(100dvh-3.5rem)] flex-col bg-[#282241] py-4">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-white/70" role="status" aria-live="polite">
            <span className="sr-only">Jobs</span>
            {seconds}s
          </div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            Reviewed before publish
          </div>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center" role="status">
        <span className="sr-only">Loading jobs</span>
        <Compass className="h-32 w-32 text-[#5eead4]" spinning />
      </div>
    </section>
  );
}
