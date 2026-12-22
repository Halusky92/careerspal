import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import EmailAlertBar from "../../components/EmailAlertBar";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { loadCompaniesForTier } from "../../lib/companiesBoard";
import CompaniesClient from "./CompaniesClient";

const getBaseUrl = () => getCanonicalSiteUrl();

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/companies`;
  const title = "Companies hiring — CareersPal";
  const description = "Browse companies with live Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles.";

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const revalidate = 300;

function ListFallback() {
  return (
    <div className="mt-2 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-4" aria-hidden="true">
      <div className="hidden lg:block" />
      <div className="min-w-0 max-w-xl space-y-2">
        <div className="h-9 w-52 max-w-full rounded-xl border border-[#D5CDE3] bg-[#F8F7FC]" />
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-24 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0]" />
        ))}
      </div>
    </div>
  );
}

async function CompaniesResults() {
  let companies: Awaited<ReturnType<typeof loadCompaniesForTier>> = [];
  try {
    companies = await loadCompaniesForTier("guest");
  } catch {
    companies = [];
  }

  if (companies.length === 0) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-[#D5CDE3] bg-[#E9E5F0] p-6 text-center">
        <p className="font-semibold text-[#231F33]">No companies to show yet.</p>
        <p className="mt-1 text-sm text-[#5F5A6B]">Check the job board for the latest roles.</p>
        <Link href="/jobs" className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E]">
          Browse jobs
        </Link>
      </div>
    );
  }

  return (
    <>
      <nav className="sr-only" aria-label="Company pages">
        <ul>
          {companies.map((company) => (
            <li key={company.slug}>
              <Link href={`/companies/${company.slug}`}>{company.name}</Link>
            </li>
          ))}
        </ul>
      </nav>
      <CompaniesClient companies={companies} />
    </>
  );
}

export default function CompaniesPage() {
  return (
    <div className="bg-[#282241] pb-6">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-white">Companies with live roles</h1>
        <div className="mt-2 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-center lg:gap-4">
          <div className="hidden lg:block" aria-hidden="true" />
          <div className="min-w-0 max-w-xl flex flex-nowrap items-center gap-2">
            <Link href="/jobs" className="inline-flex h-8 shrink-0 items-center rounded-lg border border-white/20 bg-[#302943] px-3 text-xs font-medium text-white">
              Browse jobs
            </Link>
            <EmailAlertBar href="/alerts" audience="guest" layout="inline" />
          </div>
        </div>
        <Suspense fallback={<ListFallback />}>
          <CompaniesResults />
        </Suspense>
      </div>
    </div>
  );
}
