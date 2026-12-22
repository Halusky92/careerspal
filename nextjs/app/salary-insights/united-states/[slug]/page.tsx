import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SalaryRoleView from "../../../../components/SalaryRoleView";
import { salaryUnitedStatesRoleForBoard } from "../../../../lib/salaryBoardCache";
import { getCanonicalSiteUrl } from "../../../../lib/alerts/siteUrl";
import { loadCachedBoardCatalog } from "../../../../lib/publicBoardCatalog";
import { indexableTitleHubPages, titleHubForSalarySlug } from "../../../../lib/titleHubPages";
import { isUnitedStatesSalaryRoleSlug } from "../../../../lib/unitedStatesSalary";

export const revalidate = 300;

type PageProps = { params: Promise<{ slug: string }> };

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isUnitedStatesSalaryRoleSlug(slug)) notFound();
  const role = await salaryUnitedStatesRoleForBoard(slug).catch(() => null);
  if (!role) notFound();
  const canonicalUrl = `${getCanonicalSiteUrl()}/salary-insights/united-states/${slug}`;
  const title = `${role.label} pay in the United States — CareersPal`;
  const description = `The median listing midpoint for ${role.label} in the United States on CareersPal is ${money(role.median)} a year, from ${role.count} listings. USD only. Not a market-wide salary survey.`;
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function UnitedStatesSalaryRolePage({ params }: PageProps) {
  const { slug } = await params;
  if (!isUnitedStatesSalaryRoleSlug(slug)) notFound();
  const role = await salaryUnitedStatesRoleForBoard(slug).catch(() => null);
  if (!role) notFound();
  const hub = titleHubForSalarySlug(slug);
  const catalog = hub ? await loadCachedBoardCatalog().catch(() => []) : [];
  const shipped = hub ? indexableTitleHubPages(catalog).find((entry) => entry.page.slug === hub.slug) : null;
  return (
    <SalaryRoleView
      role={role}
      jobsHref={shipped?.page.path ?? null}
      jobsLabel={shipped ? shipped.page.heading : null}
      indexHref="/salary-insights/united-states"
      indexLabel="United States roles"
      relatedHref={`/salary-insights/${slug}`}
      relatedLabel={`${role.label} pay on the board`}
      heading={`${role.label} pay in the United States`}
      scope="in the United States"
    />
  );
}
