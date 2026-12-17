import type { Metadata } from "next";
import AlertsClient from "./AlertsClient";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";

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

export default function AlertsPage() {
  // Desktop height is the viewport minus the sticky nav (h-14) and its 1px border.
  return (
    <div
      data-hide-site-footer
      data-alerts-fit
      className="bg-[#282241] lg:flex lg:h-[calc(100dvh-3.5rem-1px)] lg:justify-center lg:overflow-hidden lg:px-6 lg:py-3"
    >
      <div className="mx-auto flex w-full max-w-lg flex-col px-4 py-10 lg:mx-0 lg:min-h-0 lg:w-full lg:max-w-6xl lg:flex-1 lg:px-0 lg:py-0">
        <header className="shrink-0 pb-6 text-center text-white lg:pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5eead4]">Job alerts</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl lg:mt-1 lg:text-2xl">New Ops roles by email.</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-white/80 lg:mt-1 lg:text-xs lg:leading-5">
            An account is required. A free account gets one email on Tuesday. Premium sends instant matches from your saved filters, and those stop when the membership ends.
          </p>
        </header>
        <AlertsClient />
      </div>
    </div>
  );
}

