import type { Metadata } from "next";
import SupportForm from "./SupportForm";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { absoluteJobUrl, jobReportFromSearch, jobReportMessage, readJobReportParam } from "../../lib/jobReport";
import { publicOperator } from "../../lib/operator";

export async function generateMetadata(): Promise<Metadata> {
  const canonicalUrl = `${getCanonicalSiteUrl()}/support`;
  const title = "Support — CareersPal";
  const description = "Questions about a role, a listing, billing, or the board. Write to CareersPal and the reply goes to your email.";
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: { title, description, url: canonicalUrl, type: "website" },
  };
}

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const origin = getCanonicalSiteUrl();
  const parsed = jobReportFromSearch({
    jobId: readJobReportParam(params.jobId),
    jobUrl: readJobReportParam(params.jobUrl),
    company: readJobReportParam(params.company),
    reason: readJobReportParam(params.reason),
  });
  const report = parsed ? { ...parsed, jobUrl: absoluteJobUrl(parsed.jobUrl, origin) } : null;
  const operator = publicOperator();
  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">Support</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">Write to us</h1>
      <p className="mt-2 text-sm leading-6 text-white/80">
        A role, a listing, billing, or the board. The reply goes to the email you enter. You can also write{" "}
        <a href={`mailto:${operator.email}`} className="font-medium text-[#5eead4] hover:text-white">
          {operator.email}
        </a>
        .
      </p>
      <div className="mt-5 rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-slate-900">
        <SupportForm
          initialTopic={report ? "Something else" : undefined}
          initialMessage={report ? jobReportMessage(report, origin) : undefined}
          report={report}
        />
      </div>
    </div>
  );
}
