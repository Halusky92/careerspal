import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SalaryRoleView from "../../../components/SalaryRoleView";
import { salaryRoleForBoard, salaryUnitedStatesRoleForBoard } from "../../../lib/salaryBoardCache";
import { isUnitedStatesSalaryRoleSlug } from "../../../lib/unitedStatesSalary";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { indexableTitleHubPages, titleHubForSalarySlug } from "../../../lib/titleHubPages";

export const revalidate = 300;

type PageProps = { params: Promise<{ slug: string }> };

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const role = await salaryRoleForBoard(slug).catch(() => null);
  const canonicalUrl = `${getCanonicalSiteUrl()}/salary-insights/${slug}`;
  if (!role) notFound();
  const title = `${role.label} pay — CareersPal`;
  const description = `The median listing midpoint for ${role.label} on CareersPal is ${money(role.median)} a year, from ${role.count} listings. USD only. Not a market-wide salary survey.`;
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function SalaryRolePage({ params }: PageProps) {
  const { slug } = await params;
  const role = await salaryRoleForBoard(slug).catch(() => null);
  if (!role) notFound();
  const hub = titleHubForSalarySlug(slug);
  const catalog = hub ? await loadCachedBoardCatalog().catch(() => []) : [];
  const shipped = hub ? indexableTitleHubPages(catalog).find((entry) => entry.page.slug === hub.slug) : null;
  const usRole = isUnitedStatesSalaryRoleSlug(slug) ? await salaryUnitedStatesRoleForBoard(slug).catch(() => null) : null;
  return (
    <SalaryRoleView
      role={role}
      jobsHref={shipped?.page.path ?? null}
      jobsLabel={shipped ? shipped.page.heading : null}
      relatedHref={usRole ? `/salary-insights/united-states/${slug}` : null}
      relatedLabel={usRole ? "United States listing pay" : null}
    />
  );
}
