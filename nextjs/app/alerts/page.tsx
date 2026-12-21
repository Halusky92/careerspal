import type { Metadata } from "next";
import AlertsClient from "./AlertsClient";
import { AlertsCornerBoat, AlertsSheetProvider } from "../../components/AlertsSheet";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";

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
  // Desktop min-height is the viewport minus the sticky nav (h-14) and its 1px border.
  // Extra space centers the card. The page grows with the form and uses normal browser scrolling.
  return (
    <div
      data-hide-site-footer
      className="relative bg-[#282241] lg:flex lg:min-h-[calc(100dvh-3.5rem-1px)] lg:flex-col lg:px-4"
    >
      <AlertsSheetProvider initialSheet={initialSheet}>
        <div className="relative mx-auto flex w-full max-w-[860px] flex-col px-4 py-3 lg:m-auto lg:px-0 lg:py-0">
          <AlertsCornerBoat />
          <AlertsClient initialSheet={initialSheet} />
        </div>
      </AlertsSheetProvider>
    </div>
  );
}

