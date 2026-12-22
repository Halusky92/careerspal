import type { Metadata } from "next";
import SalaryBoard from "../../components/SalaryBoard";
import { salaryIndexForBoard } from "../../lib/salaryBoardCache";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import type { SalaryIndex } from "../../lib/salaryBoardSummary";

export const revalidate = 300;

const EMPTY: SalaryIndex = { postings: 0, companies: 0, median: 0, newestAt: null, categories: [] };

export async function generateMetadata(): Promise<Metadata> {
  const canonicalUrl = `${getCanonicalSiteUrl()}/salary-insights`;
  const title = "Pay on the board by role — CareersPal";
  const description =
    "Listing midpoints for Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles on CareersPal. USD roles only. Not a market-wide salary survey.";
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function SalaryInsightsPage() {
  let index = EMPTY;
  try {
    index = await salaryIndexForBoard();
  } catch {
    index = EMPTY;
  }
  return (
    <SalaryBoard
      index={index}
      relatedHref="/salary-insights/united-states"
      relatedLabel="United States listing pay"
    />
  );
}
