import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, cache } from "react";
import EmailAlertBar from "../../components/EmailAlertBar";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import type { BoardTier } from "../../lib/boardAccess";
import { loadCompaniesForTier } from "../../lib/companiesBoard";
import { viewerTier } from "../../lib/viewerTier";
import CompaniesClient from "./CompaniesClient";

const getBaseUrl = () => getCanonicalSiteUrl();
const tierForRequest = cache(viewerTier);

function audienceFor(tier: BoardTier): "guest" | "account" | "premium" {
  if (tier === "paid") return "premium";
  if (tier === "registered") return "account";
  return "guest";
}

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

export const dynamic = "force-dynamic";

function CountFallback() {
  return <div className="mt-0.5 h-4 w-24 rounded bg-slate-200/70" aria-hidden="true" />;
}

function AlertFallback() {
  return <div className="mx-auto mt-2.5 h-12 w-full max-w-2xl rounded-xl bg-indigo-50" aria-hidden="true" />;
}

function ListFallback() {
  return (
    <div className="mt-3" aria-hidden="true">
      <div className="h-10 rounded-lg bg-slate-200/70" />
      <div className="mt-3 space-y-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-16 rounded-xl bg-white" />
        ))}
      </div>
    </div>
  );
}

async function CompaniesCount() {
  let count = 0;
  try {
    count = (await loadCompaniesForTier(await tierForRequest())).length;
  } catch {
    count = 0;
  }
  return (
    <p className="mt-0.5 text-sm text-slate-600">
      {count} {count === 1 ? "company" : "companies"}
    </p>
  );
}

async function CompaniesAlert() {
  const tier = await tierForRequest();
  return (
    <div className="mt-2.5">
      <EmailAlertBar href="/alerts" audience={audienceFor(tier)} />
    </div>
  );
}

async function CompaniesResults() {
  let companies: Awaited<ReturnType<typeof loadCompaniesForTier>> = [];
  try {
    companies = await loadCompaniesForTier(await tierForRequest());
  } catch {
    companies = [];
  }

  if (companies.length === 0) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center">
        <p className="font-medium text-slate-800">No companies to show yet.</p>
        <p className="mt-1 text-sm text-slate-600">Check the job board for the latest roles.</p>
        <Link href="/jobs" className="mt-4 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white">
          Browse jobs
        </Link>
      </div>
    );
  }

  return <CompaniesClient companies={companies} />;
}

export default function CompaniesPage() {
  return (
    <div className="bg-[#F8F9FD] pb-6">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Companies with live roles</h1>
        <Suspense fallback={<CountFallback />}>
          <CompaniesCount />
        </Suspense>
        <div className="mt-2 flex items-center gap-2">
          <Link href="/post-a-job" className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700">
            Post a job
          </Link>
          <Link href="/jobs" className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700">
            Browse jobs
          </Link>
        </div>
        <Suspense fallback={<AlertFallback />}>
          <CompaniesAlert />
        </Suspense>
        <Suspense fallback={<ListFallback />}>
          <CompaniesResults />
        </Suspense>
      </div>
    </div>
  );
}
