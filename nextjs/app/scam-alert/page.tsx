import type { Metadata } from "next";
import Link from "next/link";
import { jobReportFromSearch, jobReportSupportHref, readJobReportParam } from "../../lib/jobReport";

export const metadata: Metadata = {
  title: "Scam alert — CareersPal",
  description: "How a listing is checked, and how to report one that looks wrong.",
};

export default async function ScamAlertPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const report = jobReportFromSearch({
    jobId: readJobReportParam(params.jobId),
    jobUrl: readJobReportParam(params.jobUrl),
    company: readJobReportParam(params.company),
    reason: readJobReportParam(params.reason),
  });
  const supportHref = report ? jobReportSupportHref(report) : "/support";
  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Scam alert</h1>
        <p className="mt-2 text-sm leading-6 text-white/80">
          A listing is reviewed before it is published. The check covers a salary range, a clear scope, and a working apply link. It is not a guarantee that the role is still open, that the company will reply, or that the workplace is fair.
        </p>
        <ul className="mt-6 space-y-3 text-sm leading-6 text-white/85">
          <li>Apply on the company site. CareersPal does not ask you to pay to apply.</li>
          <li>We do not screen candidates and we do not send your profile to employers.</li>
          <li>A company name on a listing is not a verified badge unless that company page shows Verified.</li>
        </ul>
        <p className="mt-6 text-sm leading-6 text-white/85">
          If a listing asks you to pay, move the conversation off the company site, or does not match the role, write to us from the{" "}
          <Link href={supportHref} className="font-medium text-[#5eead4] hover:text-white">
            support form
          </Link>
          .
          {report
            ? ` This report already includes ${report.company || "the company"}, the job id, the job link, and the reason.`
            : " Include the job link."}
        </p>
      </div>
    </div>
  );
}
