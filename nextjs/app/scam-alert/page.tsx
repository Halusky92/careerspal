import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Scam alert — CareersPal",
  description: "How a listing is checked, and how to report one that looks wrong.",
};

export default function ScamAlertPage() {
  return (
    <div className="bg-white">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Scam alert</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          A listing is reviewed before it is published. The check covers a salary range, a clear scope, and a working apply link. It is not a guarantee that the role is still open, that the company will reply, or that the workplace is fair.
        </p>
        <ul className="mt-6 space-y-3 text-sm leading-6 text-slate-700">
          <li>Apply on the company site. CareersPal does not ask you to pay to apply.</li>
          <li>We do not screen candidates and we do not send your profile to employers.</li>
          <li>A company name on a listing is not a verified badge unless that company page shows Verified.</li>
        </ul>
        <p className="mt-6 text-sm leading-6 text-slate-700">
          If a listing asks you to pay, move the conversation off the company site, or does not match the role, write to us from the{" "}
          <Link href="/support" className="font-medium text-indigo-700 hover:text-indigo-900">
            support form
          </Link>
          . Include the job link.
        </p>
      </div>
    </div>
  );
}
