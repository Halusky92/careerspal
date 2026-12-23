"use client";

import Link from "next/link";
import SaveCompanyButton, { useSavedCompanies } from "./SaveCompanyButton";

export default function CompanyAlertCard({ slug, name }: { slug: string; name: string }) {
  const saved = useSavedCompanies();
  const following = saved.isSaved(slug);

  return (
    <section className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-[#231F33]">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5F5A6B]">Job alerts</div>
      <h2 className="mt-1 text-base font-semibold text-[#231F33]">Hear when {name} adds a role</h2>
      <p className="mt-2 text-sm leading-5 text-[#5F5A6B]">
        An account is required. Saving this company follows it. A free account gets one Tuesday email. Premium sends
        instant alerts until the membership ends.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#D5CDE3] bg-[#F1EEF7] px-3 text-sm font-medium text-[#231F33]">
          <SaveCompanyButton slug={slug} name={name} />
          {following ? "Following" : "Save company"}
        </span>
        <Link
          href="/alerts?sheet=companies"
          className="inline-flex h-9 items-center rounded-lg bg-[#0F766E] px-3 text-sm font-medium text-white hover:bg-[#0D9488]"
        >
          Set alert
        </Link>
      </div>
    </section>
  );
}
