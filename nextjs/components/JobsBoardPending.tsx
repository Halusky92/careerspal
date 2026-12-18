import Compass from "./Compass";

/**
 * The blank /jobs shell. The label row stays where it is.
 * The compass waits in the empty area under that row, and stays invisible
 * through a fast paint so it does not flash.
 */
export default function JobsBoardPending() {
  return (
    <section className="cp-jobs-board cp-dark-board flex min-h-[calc(100dvh-3.5rem)] flex-col bg-[#282241] py-4">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-white/70">Jobs</div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            Reviewed before publish
          </div>
        </div>
      </div>
      <div className="cp-jobs-wait flex flex-1 items-center justify-center" role="status">
        <span className="sr-only">Loading jobs</span>
        <Compass className="h-16 w-16 text-[#5eead4]" spinning />
      </div>
    </section>
  );
}
