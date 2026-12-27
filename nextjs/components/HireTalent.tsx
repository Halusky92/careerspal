import Link from "next/link";
import { PLAN_PRICE_LINE } from "../lib/plans";
import PublicSubscriberNoteClient from "./PublicSubscriberNoteClient";

interface HireTalentProps {
  companyNames?: string[];
}

const STEPS = [
  { title: "Post", text: "Salary, scope, and a working apply link." },
  { title: "Review", text: "Checked before it is published. Not a timed SLA." },
  { title: "Live", text: "On the public board after review. People apply on your link." },
];

export default function HireTalent({ companyNames = [] }: HireTalentProps) {
  const logosLabel = companyNames.length < 2 ? null : companyNames.slice(0, 6);

  return (
    <div>
      <section className="bg-[#282241] text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">For employers</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight">
            A listing on the board. Your apply link.
          </h1>
          <p className="mt-3 text-[15px] sm:text-base text-[#E8E4F2] max-w-lg mx-auto leading-relaxed">
            Ops, Systems, Automation, RevOps, Product Ops, Chief of Staff. Candidates apply on your ATS or careers page.
          </p>

          <ol className="mt-7 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-sm font-semibold text-[#F4F1FA]">
            {STEPS.map((step, index) => (
              <li key={step.title} className="inline-flex items-center gap-2 sm:gap-3">
                <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1.5">
                  <span className="text-teal-200 mr-1.5">{index + 1}.</span>
                  {step.title}
                </span>
                {index < STEPS.length - 1 ? (
                  <span className="text-teal-200" aria-hidden>
                    →
                  </span>
                ) : null}
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-col items-center">
            <Link
              href="/post-a-job"
              className="inline-flex h-12 items-center px-10 rounded-lg bg-teal-600 text-white text-base font-semibold hover:bg-teal-700"
            >
              Post a job
            </Link>
            <Link
              href="/pricing"
              className="mt-3 text-sm font-medium text-[#E8E4F2] hover:text-white"
            >
              See pricing
            </Link>
          </div>
          <p className="mt-4 text-sm text-[#E8E4F2]">{PLAN_PRICE_LINE}</p>
        </div>
      </section>

      {logosLabel && (
        <section className="border-t border-white/10 bg-[#282241]">
          <div className="max-w-4xl mx-auto px-4 py-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
            {logosLabel.map((name) => (
              <span key={name} className="text-sm font-semibold text-[#F4F1FA] tracking-tight">
                {name}
              </span>
            ))}
          </div>
          <p className="pb-3 text-center text-[11px] text-[#C4BED4]">Companies with live roles. Not endorsements.</p>
        </section>
      )}

      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <ol className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-[#4A4568] bg-[#353050] px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#E8E4F2]">
                {index + 1}. {step.title}
              </p>
              <p className="mt-2 text-sm text-[#F4F1FA]">{step.text}</p>
            </li>
          ))}
        </ol>

        <ul className="mt-6 space-y-2 text-sm text-[#E8E4F2]">
          <li>After review, your listing is on the public board. People apply on your link.</li>
          <li>
            Published roles can appear in weekly email alerts. Not a guaranteed send or a promised volume.
            <PublicSubscriberNoteClient className="mt-1 text-sm text-[#C4BED4]" />
          </li>
          <li>Featured Pro stays in a labeled zone above the regular list for 30 days. Standard stays in the list.</li>
        </ul>

        <div className="mt-8 flex flex-col items-center">
          <Link
            href="/post-a-job"
            className="inline-flex h-11 items-center px-6 rounded-lg bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
          >
            Post a job
          </Link>
          <Link
            href="/jobs"
            className="mt-3 text-sm font-medium text-[#E8E4F2] hover:text-teal-200"
          >
            See the board
          </Link>
        </div>
      </section>
    </div>
  );
};
