import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SalaryRoleView from "../../../components/SalaryRoleView";
import { salaryRoleForBoard } from "../../../lib/salaryBoardCache";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(amount))}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const role = await salaryRoleForBoard(slug).catch(() => null);
  const canonicalUrl = `${getCanonicalSiteUrl()}/salary-insights/${slug}`;
  if (!role) {
    return { title: "Pay on the board — CareersPal", alternates: { canonical: canonicalUrl } };
  }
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
  return <SalaryRoleView role={role} />;
}
