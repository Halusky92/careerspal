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
    "A weekly Tuesday email for Ops, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles. An account is required.";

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
    <div className="bg-[#f4f6f8]">
      <section className="bg-[#2A2344] px-4 pb-20 pt-12 text-center text-white sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-indigo-200">Job alerts</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">New Ops roles by email.</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-indigo-100/80">
          Once a week, on Tuesday, after a role is public. An account is required.
        </p>
      </section>
      <div className="mx-auto -mt-12 max-w-lg px-4 pb-16">
        <AlertsClient initialCategory={initialCategory} subscriberCount={subscriberCount} />
      </div>
    </div>
  );
}

