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

function CountFallback() {
  return <div className="mt-0.5 h-4 w-24 rounded bg-slate-200/70" aria-hidden="true" />;
}

function ListFallback() {
  return (
    <div className="mt-3" aria-hidden="true">
      <div className="h-10 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC]" />
      <div className="mt-3 space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-24 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0]" />
        ))}
      </div>
    </div>
  );
}

async function CompaniesCount() {
  let count = 0;
  try {
    count = (await loadCompaniesForTier("guest")).length;
  } catch {
    count = 0;
  }
  return (
    <p className="mt-0.5 text-sm text-white/75">
      {count} {count === 1 ? "company" : "companies"}
    </p>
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

  return <CompaniesClient companies={companies} />;
}

export default function CompaniesPage() {
  return (
    <div className="bg-[#282241] pb-6">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-white">Companies with live roles</h1>
        <Suspense fallback={<CountFallback />}>
          <CompaniesCount />
        </Suspense>
        <div className="mt-2 flex flex-nowrap items-center gap-2">
          <Link href="/jobs" className="inline-flex h-8 shrink-0 items-center rounded-lg border border-white/20 bg-[#302943] px-3 text-xs font-medium text-white">
            Browse jobs
          </Link>
          <EmailAlertBar href="/alerts" audience="guest" layout="inline" />
        </div>
        <Suspense fallback={<ListFallback />}>
          <CompaniesResults />
        </Suspense>
      </div>
    </div>
  );
}
