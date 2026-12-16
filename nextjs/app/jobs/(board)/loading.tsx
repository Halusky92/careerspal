export default function JobsLoading() {
  return (
    <section className="cp-jobs-board cp-dark-board min-h-[100dvh] bg-[#282241] py-4">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-white/70">Jobs</div>
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600">
            Reviewed before publish
          </div>
        </div>
      </div>
    </section>
  );
}
