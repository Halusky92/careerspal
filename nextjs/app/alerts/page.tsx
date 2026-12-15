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
  return (
    <div className="bg-[#282241]">
      <section className="bg-[#282241] px-4 pb-20 pt-12 text-center text-white sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5eead4]">Job alerts</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">New Ops roles by email.</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/80">
          An account is required. A free account gets one email on Tuesday. Premium sends instant matches from your saved filters, and those stop when the membership ends.
        </p>
      </section>
      <div className="mx-auto -mt-12 max-w-lg px-4 pb-16">
        <AlertsClient />
      </div>
    </div>
  );
}

