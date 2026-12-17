import Link from "next/link";

export default function CompaniesLoading() {
  return (
    <div className="min-h-[100dvh] bg-[#282241] pb-6">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-white">Companies with live roles</h1>
        <div className="mt-2 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-4">
          <div className="hidden lg:block" />
          <div className="min-w-0 max-w-xl">
            <div className="flex flex-nowrap items-center gap-2">
              <Link href="/jobs" className="inline-flex h-8 shrink-0 items-center rounded-lg border border-white/20 bg-[#302943] px-3 text-xs font-medium text-white">
                Browse jobs
              </Link>
              <div className="h-8 w-24 shrink-0 rounded-lg bg-indigo-100" />
              <div className="h-8 w-20 shrink-0 rounded-lg bg-indigo-200" />
            </div>
            <div className="mt-2 h-9 w-52 max-w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC]" />
            <div className="mt-2 space-y-3">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-24 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
