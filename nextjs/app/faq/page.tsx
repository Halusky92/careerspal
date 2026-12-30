import type { Metadata } from "next";
import Link from "next/link";
import { formatPremiumUsd } from "../../lib/boardAccess";
import { activePremiumCatalog } from "../../lib/premiumCatalog";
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
    a: "No. Job pages are public as soon as a listing is published.",
  },
  {
    q: "How do I apply?",
    a: "On the company’s own link. With an upgrade, Apply opens. CareersPal does not take the application and does not send your profile to employers.",
  },
  {
    q: "When do job alerts go out?",
    a: "Once a week, on Tuesday, after a role is public. An account is required. A free account saves one search and gets that email. Premium sends instant matches from saved filters, and those stop when the membership ends.",
  },
  {
    q: "What does Premium add?",
    a: (() => {
      const catalog = activePremiumCatalog();
      const monthly = formatPremiumUsd((catalog.plans.month?.unitAmount || 1199) / 100);
      const yearly = formatPremiumUsd((catalog.plans.year?.unitAmount || 7499) / 100);
      const quarterly = catalog.plans.quarter
        ? ` or ${formatPremiumUsd(catalog.plans.quarter.unitAmount / 100)} every 3 months`
        : "";
      return `Premium is ${monthly} a month${quarterly} or ${yearly} a year. Instant alerts from saved filters go out until the membership ends. The board itself stays open. Canceling keeps Premium until the end of the paid period.`;
    })(),
  },
  {
    q: "What does an employer pay?",
    a: `The first Standard listing per company and account is free. After that, Standard is $${PLAN_PRICES.standard} and Featured Pro is $${PLAN_PRICES.pro}, each for 30 days. Elite is not offered right now. A listing is reviewed before it goes on the public board. That review is not a timed promise.`,
  },
];

export default function FaqPage() {
  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight text-white">FAQ</h1>
        <p className="mt-2 text-sm text-white/75">How the board works today.</p>
        <dl className="mt-8 space-y-3">
          {ITEMS.map((item) => (
            <div key={item.q} className="rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] px-5 py-4 text-slate-900">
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
