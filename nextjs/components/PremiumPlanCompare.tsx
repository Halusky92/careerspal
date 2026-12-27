import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";

const FREE_LINES = [
  "Every live role stays on the board.",
  "One saved search.",
  "One email on Tuesday.",
  "Apply opens with Premium.",
] as const;

const PREMIUM_LINES = [
  "Every live role stays on the board.",
  "One saved search.",
  "Instant matches from saved filters, until the membership ends.",
  "Apply is on the company site. With an upgrade, Apply opens.",
] as const;

export default function PremiumPlanCompare({ className = "" }: { className?: string }) {
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);

  return (
    <section className={className} aria-label="Free and Premium">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-white">Free and Premium</h2>
      <div className="mx-auto mt-6 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
        <article className="rounded-lg border border-white/15 bg-white/5 px-5 py-5 text-left">
          <p className="text-sm font-semibold text-white">Free</p>
          <p className="mt-1 text-sm text-white/70">$0</p>
          <ul className="mt-4 space-y-2 text-sm leading-5 text-white/80">
            {FREE_LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </article>
        <article className="cp-premium-fact rounded-lg px-5 py-5 text-left">
          <p className="text-sm font-semibold text-white">Premium</p>
          <p className="mt-1 text-sm text-white">
            {monthly} a month or {yearly} a year
          </p>
          <ul className="mt-4 space-y-2 text-sm leading-5 text-white/80">
            {PREMIUM_LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
