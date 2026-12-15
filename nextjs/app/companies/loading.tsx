export default function CompaniesLoading() {
  return (
    <div className="bg-[#282241] pb-6">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <div className="h-7 w-64 rounded bg-slate-200/80" />
        <div className="mt-1.5 h-4 w-24 rounded bg-slate-200/70" />
        <div className="mt-2 flex flex-nowrap items-center gap-2">
          <div className="h-8 w-24 shrink-0 rounded-lg bg-slate-200/80" />
          <div className="h-8 w-24 shrink-0 rounded-lg bg-slate-200/80" />
          <div className="h-8 w-24 shrink-0 rounded-lg bg-indigo-100" />
          <div className="h-8 w-20 shrink-0 rounded-lg bg-indigo-200" />
        </div>
        <div className="mt-3 h-10 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC]" />
        <div className="mt-3 space-y-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-24 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0]" />
          ))}
        </div>
      </div>
    </div>
  );
}
