import type { Metadata } from "next";
import Link from "next/link";
import { companiesFromBoard, getBoardCatalog } from "../../lib/publicBoardCatalog";
import CompaniesClient from "./CompaniesClient";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { listingsForViewer } from "../../lib/listingWindow";
import { isOnNicheJob } from "../../lib/nicheScope";
import { withoutHiddenStatuses } from "../../lib/publicListPreview";
import { viewerTier } from "../../lib/viewerTier";

const getBaseUrl = () => getCanonicalSiteUrl();

async function fetchCompaniesWithLiveRoles() {
  try {
    const tier = await viewerTier();
    const jobs = listingsForViewer(withoutHiddenStatuses((await getBoardCatalog()).filter((job) => isOnNicheJob(job))), tier);
    return { companies: companiesFromBoard(jobs), tier };
  } catch {
    return { companies: [], tier: "guest" as const };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/companies`;
  const title = "Companies hiring — CareersPal";
  const description = "Browse companies with live RevOps, Sales Operations, Product Ops, Business Operations, Business Systems, GTM Operations, and Chief of Staff roles.";

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const dynamic = "force-dynamic";

export default async function CompaniesPage() {
  const { companies, tier } = await fetchCompaniesWithLiveRoles();
  const audience = tier === "paid" ? "premium" : tier === "registered" ? "account" : "guest";

  if (companies.length === 0) {
    return (
      <div className="bg-[#F8F9FD] pb-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">Companies with live roles</h1>
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center">
            <p className="text-slate-800 font-medium">No companies to show yet.</p>
            <p className="mt-1 text-sm text-slate-600">Check the job board for the latest roles.</p>
            <Link href="/jobs" className="mt-4 inline-flex h-9 items-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white">
              Browse jobs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <CompaniesClient companies={companies} audience={audience} />;
}
