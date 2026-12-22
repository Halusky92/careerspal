import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SalaryBoard from "../../../components/SalaryBoard";
import { indexableUnitedStatesSalaryRoles, salaryUnitedStatesIndexForBoard } from "../../../lib/salaryBoardCache";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { SALARY_ROLE_MIN, type SalaryIndex } from "../../../lib/salaryBoardSummary";

export const revalidate = 300;

const EMPTY: SalaryIndex = { postings: 0, companies: 0, median: 0, newestAt: null, categories: [] };

export async function generateMetadata(): Promise<Metadata> {
  const index = await salaryUnitedStatesIndexForBoard().catch(() => null);
  if (!index || index.postings < SALARY_ROLE_MIN) notFound();
  const canonicalUrl = `${getCanonicalSiteUrl()}/salary-insights/united-states`;
  const title = "United States pay on the board — CareersPal";
  const description =
    "Listing midpoints for United States Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles on CareersPal. USD roles only. Not a market-wide salary survey.";
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function UnitedStatesSalaryInsightsPage() {
  let index = EMPTY;
  let nestedRoleSlugs: string[] = [];
  try {
    index = await salaryUnitedStatesIndexForBoard();
    nestedRoleSlugs = (await indexableUnitedStatesSalaryRoles()).map((role) => role.slug);
  } catch {
    index = EMPTY;
    nestedRoleSlugs = [];
  }
  if (index.postings < SALARY_ROLE_MIN) notFound();
  const lead =
    index.postings > 0
      ? `Listing midpoints from ${index.postings.toLocaleString("en-US")} United States ${index.postings === 1 ? "posting" : "postings"} with a published USD pay range${index.companies > 0 ? ` at ${index.companies.toLocaleString("en-US")} ${index.companies === 1 ? "company" : "companies"}` : ""}. Not a market-wide salary survey.`
      : "Listing midpoints from published USD pay ranges on live United States roles. Not a market-wide salary survey.";
  return (
    <SalaryBoard
      index={index}
      heading="United States pay on the board"
      lead={lead}
      nestedRoleSlugs={nestedRoleSlugs}
      relatedHref="/salary-insights"
      relatedLabel="Pay on the board by role"
    />
  );
}
