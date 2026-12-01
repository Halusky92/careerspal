import type { Metadata } from "next";
import AlertsClient from "./AlertsClient";
import { getPublicSubscriberCount } from "../../lib/countAlertSubscribers";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const getBaseUrl = () => getCanonicalSiteUrl();

const getParam = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = getBaseUrl();
  const canonicalUrl = `${baseUrl}/alerts`;
  const title = "Job alerts — CareersPal";
  const description =
    "Tuesday and Friday email for RevOps, Sales Operations, Product Ops, Business Operations, Business Systems, GTM Operations, and Chief of Staff roles. No account required.";

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function AlertsPage({ searchParams }: PageProps) {
  const resolved = (await searchParams) || {};
  const initialCategory = getParam(resolved.category) || getParam(resolved.query) || null;
  const subscriberCount = await getPublicSubscriberCount();

  return (
    <div className="bg-[#F8F9FD] pb-12">
      <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-6">
        <AlertsClient initialCategory={initialCategory} subscriberCount={subscriberCount} />
      </div>
    </div>
  );
}

