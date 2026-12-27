import type { Metadata } from "next";
import AlertsClient from "./AlertsClient";
import { AlertsSheetProvider } from "../../components/AlertsSheet";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { loadCompaniesForTier } from "../../lib/companiesBoard";

type AlertsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const getBaseUrl = () => getCanonicalSiteUrl();

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/alerts`;
  const title = "Job alerts — CareersPal";
  const description =
    "An account is required. A free account gets one Tuesday email. Premium sends instant matches from saved filters until the membership ends.";

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export const revalidate = 300;

export default async function AlertsPage({ searchParams }: AlertsPageProps) {
  const params = await searchParams;
  const initialSheet = params.sheet === "companies" ? "companies" : "jobs";
  let companyChoices: { slug: string; name: string }[] = [];
  try {
    companyChoices = (await loadCompaniesForTier("guest")).map((company) => ({
      slug: company.slug,
      name: company.name,
    }));
  } catch {
    companyChoices = [];
  }
  // Desktop min-height is the viewport minus the sticky nav (h-14) and its 1px border.
  // Extra space centers the card. The page grows with the form and uses normal browser scrolling.
  return (
    <div
      data-hide-site-footer
      className="relative bg-[#282241] lg:flex lg:min-h-[calc(100dvh-3.5rem-1px)] lg:flex-col lg:px-4"
    >
      <AlertsSheetProvider initialSheet={initialSheet}>
        <div className="relative mx-auto flex w-full max-w-[560px] flex-col px-4 pb-4 pt-6 lg:px-0 lg:pb-6 lg:pt-8">
          <AlertsClient initialSheet={initialSheet} companies={companyChoices} />
        </div>
      </AlertsSheetProvider>
    </div>
  );
}

