import Link from "next/link";
import Compass from "../../components/Compass";

export default function CategoriesLoading() {
  return (
    <div className="min-h-[100dvh] bg-[#282241] pb-10">
      <section className="bg-[#282241] text-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ee7b7]">CareersPal</p>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
              <p className="mt-2 text-sm leading-6 text-white/75">These are what the categories hold.</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/jobs"
                className="inline-flex h-11 items-center justify-center rounded-md bg-[#0D9488] px-5 text-sm font-semibold text-white"
              >
                Browse jobs
              </Link>
              <Link
                href="/onboard"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/20 bg-[#302943] px-5 text-sm font-semibold text-white"
              >
                <Compass className="h-4 w-4 text-[#6ee7b7]" />
                Compass
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
