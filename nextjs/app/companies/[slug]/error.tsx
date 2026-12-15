"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function CompanyError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Helpful for local debugging; in prod Next omits details but keeps a digest.
    console.error(error);
  }, [error]);

  // Failsafe: if we landed on the apex domain and RSC navigation broke, hard-redirect to www.
  // This avoids the "Server Components render" failure mode caused by cross-origin redirects.
  useEffect(() => {
    try {
      if (window.location.hostname !== "careerspal.com") return;
      const target = `https://www.careerspal.com${window.location.pathname}${window.location.search}${window.location.hash}`;
      window.location.replace(target);
    } catch {
      // noop
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#282241]">
      <div className="max-w-3xl mx-auto px-6 pt-20 pb-24">
        <div className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-8 text-center text-[#231F33]">
          <h1 className="mb-3 text-2xl font-bold text-[#231F33]">Something went wrong</h1>
          <p className="mb-6 text-sm text-[#5F5A6B]">
            This company page hit an unexpected issue. Please try again.
          </p>

          {error?.digest ? (
            <div className="mb-6">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Error digest</div>
              <div className="mt-2 break-all font-mono text-xs text-[#231F33]">{error.digest}</div>
              <p className="mt-3 text-xs text-[#5F5A6B]">
                Send this digest to support so we can pinpoint the server error.
              </p>
            </div>
          ) : null}

          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button
              onClick={reset}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#0D9488]"
            >
              Reload page
            </button>
            <Link
              href="/jobs"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-5 text-sm font-semibold text-[#231F33] hover:border-[#0F766E]"
            >
              Back to jobs
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

