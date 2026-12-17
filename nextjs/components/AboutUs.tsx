import React from "react";
import Link from "next/link";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";
import PremiumPlanChoices from "./PremiumPlanChoices";

const AboutUs: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">About</p>
      <h1 className="mt-2 text-xl sm:text-2xl font-semibold text-white tracking-tight">
        A board for Ops and Systems work.
      </h1>
      <p className="mt-4 text-[16px] text-white/85 leading-relaxed">
        CareersPal is a small board for Operations, Systems, Automation, RevOps, Product Ops, and Chief of Staff.
        The roles are remote and hybrid. The aim is a short list you can actually read: the pay the employer wrote,
        a clear scope, and an apply link that opens on their page.
      </p>
      <p className="mt-3 text-[16px] text-white/85 leading-relaxed">
        A listing is checked before it is published. That check covers the salary, the scope, and a working apply link.
        It is not a promise that the role is still open, or that the company will reply.
      </p>

      <div className="mt-8 space-y-8">
        <section>
          <h2 className="text-lg font-semibold text-white">What you can do here</h2>
          <ul className="mt-3 space-y-2.5 text-[15px] text-white/85 leading-relaxed">
            <li>Search the live board and filter by category, salary, region, work mode, and tools.</li>
            <li>Open a role and apply on the employer’s own page. A public role does not need an account.</li>
            <li>Read the pay when the posting states it. Ranges are not filled in when the employer left them out.</li>
            <li>
              See pay on the board as the midpoint of the USD listings in each category. It is what is on this board, not a market survey.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-white">If you want the email</h2>
          <p className="mt-3 text-[15px] text-white/85 leading-relaxed">
            The email uses the category, salary floor, and tools you choose.
          </p>
          <ul className="mt-3 space-y-2.5 text-[15px] text-white/85 leading-relaxed">
            <li>An account is required. A free account gets one email a week, on Tuesday, after a role is public.</li>
            <li>That email uses the one search the account saves.</li>
            <li>
              Premium is {formatPremiumUsd(BOARD_PREMIUM_PRICE)} a month or {formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} a year. The company application opens, and instant alerts from saved filters go out, until the membership ends. The board itself stays open.
            </li>
          </ul>
          <PremiumPlanChoices from="about" layout="priced" className="mt-4 max-w-md" />
          <p className="mt-3 text-[15px] text-white/85 leading-relaxed">
            A published role is on the public board.
          </p>
        </section>
      </div>

      <div className="mt-10 flex flex-col sm:flex-row gap-3">
        <Link
          href="/jobs"
          className="h-12 px-6 rounded-lg bg-indigo-600 text-white text-sm font-semibold inline-flex items-center justify-center hover:bg-indigo-700"
        >
          Browse jobs
        </Link>
        <Link
          href="/alerts"
          className="h-12 px-6 rounded-lg border border-slate-200 text-white text-sm font-semibold inline-flex items-center justify-center hover:bg-slate-50"
        >
          Email alerts
        </Link>
      </div>
    </div>
  );
};

export default AboutUs;
