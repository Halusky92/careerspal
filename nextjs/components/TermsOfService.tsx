import React from "react";
import { premiumPriceSentence } from "../lib/premiumCatalog";
import { publicOperator } from "../lib/operator";

const TermsOfService: React.FC = () => {
  const operator = publicOperator();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Terms</h1>
      <p className="mt-2 text-sm text-white/75">Rules for using CareersPal.</p>

      <div className="mt-6 rounded-xl border border-[#4A4568] bg-[#353050] p-5 sm:p-6 space-y-6 text-sm text-[#C4BED4] leading-relaxed">
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">1. Agreement</h2>
          <p className="mt-2">
            By using CareersPal you agree to these terms. They are governed by the laws of the Slovak Republic and the EU.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">2. Operator</h2>
          <p className="mt-2">
            CareersPal is operated by {operator.name}, a natural person in the {operator.country}. Contact{" "}
            <a href={`mailto:${operator.email}`} className="text-[#5EEAD4] hover:underline">
              {operator.email}
            </a>
            .
          </p>
          {operator.lines.length > 0 ? <p className="mt-1 text-xs text-[#C4BED4]">{operator.lines.join(" · ")}</p> : null}
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">3. Candidates</h2>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            <li>The live board is open without an account. Job pages stay public.</li>
            <li>A free account can save one search. The email goes out once a week, on Tuesday, after a role is public, and uses category, salary floor, and tools stored on the role. No email without an account.</li>
            <li>Apply on the employer’s own link. With an upgrade, Apply opens. Job pages stay public.</li>
            <li>Keep your account information accurate.</li>
            <li>We do not run a talent pool or send your profile to employers.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">4. Employers</h2>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            <li>Include a salary range for every listing.</li>
            <li>Keep listings accurate and include a working apply link.</li>
            <li>Listings are reviewed before they go live. That is not a timed SLA. After review, the listing is on the public board and available to Google.</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">5. Candidate Premium</h2>
          <p className="mt-2">
            {premiumPriceSentence()} Prices are in USD. Instant alerts from saved filters go out until the membership ends. You can save one search. A published role is on the public board. The monthly plan renews each month, the quarterly plan renews every 3 months, and the yearly plan renews each year until you cancel. A new membership uses the price shown at checkout. An existing membership keeps the price of its current subscription. Canceling keeps Premium
            until the end of the paid period. A failed renewal keeps that period while Stripe retries. A refund ends
            Premium immediately.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">6. Employer fees and billing</h2>
          <p className="mt-2">
            The first Standard listing per employer is free (Start pack). After that: Standard $79 / 30 days,
            Featured Pro $149 (USD). Featured Pro is the zone above the regular list, with a Pro label, for those 30 days.
            Elite is not offered right now. Paid listings go through Stripe. Stripe emails the receipt
            for that payment.
          </p>
          <p className="mt-2">
            Paused, closed, or archived listings can be renewed at the Standard price within 90 days. After that they
            are removed. Renewal goes to review, then the public board.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">7. Employer refunds</h2>
          <p className="mt-2">
            If a paid listing is not published after review, we refund the Stripe charge. Email {operator.email} from
            the paying account. If the listing went live, the fee is for that 30-day placement and is not refunded when
            you pause or close it.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">8. Liability</h2>
          <p className="mt-2">
            CareersPal is a job board. We review listings before publish. We do not guarantee hiring outcomes or working
            conditions.
          </p>
        </section>
        <div className="pt-4 border-t border-[#4A4568] text-xs text-[#C4BED4]">
          <p>
            {operator.name} · {operator.country} · {operator.email}
          </p>
          {operator.lines.length > 0 ? <p className="mt-1">{operator.lines.join(" · ")}</p> : null}
        </div>
      </div>
    </div>
  );
};

export default TermsOfService;
