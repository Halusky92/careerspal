import React from "react";
import { publicOperator } from "../lib/operator";

const PrivacyPolicy: React.FC = () => {
  const operator = publicOperator();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Privacy</h1>
      <p className="mt-2 text-sm text-white/75">How we handle your data.</p>

      <div className="mt-6 rounded-xl border border-[#4A4568] bg-[#353050] p-5 sm:p-6 space-y-6 text-sm text-[#C4BED4] leading-relaxed">
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">1. Controller</h2>
          <p className="mt-2">
            {operator.name}, a natural person in the {operator.country}, is the data controller. Contact{" "}
            <a href={`mailto:${operator.email}`} className="text-[#5EEAD4] hover:underline">
              {operator.email}
            </a>
            .
          </p>
          {operator.lines.length > 0 ? (
            <p className="mt-1 text-xs text-[#C4BED4]">{operator.lines.join(" · ")}</p>
          ) : (
            <p className="mt-1 text-xs text-[#C4BED4]">
              Company ID or VAT, if required, appears on the Stripe invoice.
            </p>
          )}
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">2. What we collect</h2>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            <li>Account name, email, and role (candidate or employer).</li>
            <li>Document links you save in your account. We do not send them to employers.</li>
            <li>Employer company details, billing email, and listings. Paid listings are charged in USD via Stripe.</li>
            <li>
              Technical data needed to run the site: a first-party session id, a hashed IP, the page path, visit source,
              and country from the hosting provider. We skip crawler and bot traffic. We do not use canvas or device
              fingerprinting.
            </li>
            <li>
              Vercel Web Analytics records the page, referrer, country, and device, plus counts for apply, Premium,
              checkout, confirmed signup, confirmed subscription, and confirmed alerts. Speed Insights records how
              fast the page loads. Those tools do not receive your email, account token, CV, or the page query string.
              Auth, account, dashboard, admin, checkout, and apply pages are left out of page views.
            </li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">3. Why</h2>
          <p className="mt-2">
            To run accounts, listings, and alerts; let candidates apply on the employer’s link; send alerts you asked
            for; and keep the platform secure.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">4. Legal basis</h2>
          <p className="mt-2">
            Consent (alerts), contract (job posts and employer tools), and legitimate interest (security and basic
            analytics).
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">5. Retention</h2>
          <ul className="mt-2 list-disc pl-5 space-y-1">
            <li>Account profile: while active; deleted on request or after long inactivity.</li>
            <li>Listings: while live, then kept unpublished up to 90 days for paid renewal, then removed.</li>
            <li>Payment records: as required by accounting rules (typically up to 7 years).</li>
          </ul>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">6. Processors</h2>
          <p className="mt-2">
            Supabase (data/auth), Vercel (hosting, page analytics, and speed measurement), Stripe (payments), Resend
            (email), Google (sign-in if used).
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold text-[#F4F1FA]">7. Your rights</h2>
          <p className="mt-2">
            You can ask to access, correct, delete, or export your data. Email{" "}
            <a href={`mailto:${operator.email}`} className="text-[#5EEAD4] hover:underline">
              {operator.email}
            </a>{" "}
            from the address on your account. We aim to complete requests within 30 days.
          </p>
        </section>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
