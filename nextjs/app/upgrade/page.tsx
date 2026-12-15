import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import UpgradeManageLink from "../../components/UpgradeManageLink";
import {
  BOARD_PREMIUM_PRICE,
  BOARD_PREMIUM_YEARLY_PRICE,
  formatPremiumUsd,
  premiumCheckoutOpen,
  resolvePremiumStripeKey,
} from "../../lib/boardAccess";

export const revalidate = 300;

const BENEFITS = [
  { title: "Instant alerts", text: "A matching role emails you while Premium is active. It stops when the membership ends." },
  { title: "Tuesday stays free", text: "A free account keeps one email on Tuesday." },
  { title: "More saved searches", text: "More than one saved search." },
] as const;

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="mx-auto h-4 w-4 text-teal-700" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function UpgradePage() {
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:py-14">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5eead4]">CareersPal Premium</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">
          Your next opportunity. Before everyone else on CareersPal.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/80">
          Every live role is on the board. A free account gets one email on Tuesday. Instant alerts are Premium, and they stop when the membership ends.
        </p>
        <PremiumPlanChoices from="upgrade" layout="cards" checkoutOpen={checkoutOpen} className="mx-auto mt-6 max-w-lg text-left" />
        <p className="mt-3 text-xs text-white/60">Payment via Stripe · Cancel anytime</p>
        <UpgradeManageLink />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {BENEFITS.map((item) => (
          <div key={item.title} className="rounded-xl border border-[#D5CDE3] bg-[#E9E5F0] px-3 py-3 text-center text-slate-900">
            <p className="text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">{item.text}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] p-4 text-slate-900">
        <h2 className="text-sm font-semibold text-slate-900">Choose your advantage</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-slate-400">
              <th className="py-2 text-left font-medium" />
              <th className="py-2 text-center font-medium">Free</th>
              <th className="rounded-t-lg bg-[#E9E5F0] py-2 text-center font-semibold text-slate-800">Premium</th>
            </tr>
          </thead>
          <tbody className="text-slate-700">
            {[
              ["Browse public jobs", "yes", "yes"],
              ["Saved searches", "1", "More than one"],
              ["Email alerts", "Tuesday", "After each search"],
              ["Instant alerts", "—", "While Premium is active"],
              ["Monthly price", "$0", formatPremiumUsd(BOARD_PREMIUM_PRICE)],
              ["Yearly price", "$0", formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)],
            ].map(([label, free, paid]) => (
              <tr key={label} className="border-t border-slate-100">
                <th className="py-2.5 text-left text-sm font-medium text-slate-800">{label}</th>
                <td className="py-2.5 text-center text-slate-600">{free === "yes" ? <Check /> : free === "no" ? "—" : free}</td>
                <td className="bg-[#E9E5F0] py-2.5 text-center font-medium text-slate-900">{paid === "yes" ? <Check /> : paid}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <PremiumPlanChoices from="upgrade_table" layout="cards" checkoutOpen={checkoutOpen} className="mt-5" />
      </div>

      <p className="mt-8 text-center text-xs leading-5 text-white/60">
        Monthly Premium is {formatPremiumUsd(BOARD_PREMIUM_PRICE)} and renews each month. Yearly Premium is {formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)} and renews each year. Either plan renews automatically until you cancel. Canceling keeps Premium until the end of the paid period. A failed renewal keeps that period while Stripe retries. A refund ends Premium immediately.
      </p>
    </div>
  );
}
