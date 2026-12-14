import type { Metadata } from "next";
import Link from "next/link";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../../lib/boardAccess";
import { PLAN_PRICES } from "../../lib/plans";

export const metadata: Metadata = {
  title: "FAQ — CareersPal",
  description: "How the board, alerts, Premium, and employer listings work.",
};

const ITEMS = [
  {
    q: "What is on the board?",
    a: "Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles. Remote, hybrid, and onsite appear when the listing says so. A listing shows the pay the employer included.",
  },
  {
    q: "Do I need an account to read jobs?",
    a: "No. Job pages are public. A new role stays on Premium for its first 72 hours, then it joins the public board.",
  },
  {
    q: "How do I apply?",
    a: "On the company’s own link. CareersPal does not take the application and does not send your profile to employers.",
  },
  {
    q: "When do job alerts go out?",
    a: "Once a week, on Tuesday, after a role is public. An account is required. A free account saves one search and gets that email. Premium sends a match after each search.",
  },
  {
    q: "What does Premium add?",
    a: `Premium is ${formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or ${formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. It adds more than one saved search, an email after each search, and roles from the first 72 hours. Canceling keeps Premium until the end of the paid period.`,
  },
  {
    q: "What does an employer pay?",
    a: `The first Standard listing per company and account is free. After that, Standard is $${PLAN_PRICES.standard} and Featured Pro is $${PLAN_PRICES.pro}, each for 30 days. Elite is not offered right now. A listing is reviewed before it goes on the public board. That review is not a timed promise.`,
  },
];

export default function FaqPage() {
  return (
    <div className="bg-[#f3efe6]">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">FAQ</h1>
        <p className="mt-2 text-sm text-slate-600">How the board works today.</p>
        <dl className="mt-8 space-y-3">
          {ITEMS.map((item) => (
            <div key={item.q} className="rounded-2xl border border-[#e7e2f2] bg-[#fffdf8] px-5 py-4">
              <dt className="text-sm font-semibold text-slate-900">{item.q}</dt>
              <dd className="mt-1 text-sm leading-6 text-slate-600">{item.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-sm text-slate-600">
          A listing that looks wrong can be reported on the{" "}
          <Link href="/scam-alert" className="font-medium text-indigo-700 hover:text-indigo-900">
            scam alert
          </Link>{" "}
          page.
        </p>
      </div>
    </div>
  );
}
