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

const FACES = ["#0F766E", "#0D9488", "#6d5b92", "#a394c4"];

function Face({ fill }: { fill: string }) {
  return (
    <svg viewBox="0 0 32 32" className="h-9 w-9 rounded-full ring-2 ring-[#282241]" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill={fill} />
      <circle cx="16" cy="13" r="4.5" fill="#F1EEF7" />
      <path d="M8 26.5c1.4-4.6 4-6.5 8-6.5s6.6 1.9 8 6.5" fill="#F1EEF7" />
    </svg>
  );
}

function Stars() {
  return (
    <span className="inline-flex gap-0.5 text-[#22c55e]" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M10 1.8l2.1 4.7 5.1.6-3.8 3.4.9 5-4.3-2.5L5.7 15.5l.9-5L2.8 7.1l5.1-.6L10 1.8z" />
        </svg>
      ))}
    </span>
  );
}

function Mark({ name }: { name: "board" | "link" | "mail" | "filter" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      {name === "board" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" {...common} />
          <path d="M8 9h8M8 13h5" {...common} />
        </>
      ) : null}
      {name === "link" ? <path d="M10 13a5 5 0 007.1.1l1.4-1.5a5 5 0 00-7.1-7.1L10 6M14 11a5 5 0 00-7.1-.1L5.5 12.4a5 5 0 007.1 7.1L14 18" {...common} /> : null}
      {name === "mail" ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <path d="M4 7l8 6 8-6" {...common} />
        </>
      ) : null}
      {name === "filter" ? <path d="M4 5h16l-6 7v6l-4 2v-8L4 5z" {...common} /> : null}
    </svg>
  );
}

export default function UpgradePage() {
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);
  const facts: { icon: "board" | "link" | "mail" | "filter"; title: string; text: string }[] = [
    { icon: "board", title: "The whole board is open", text: "Every live role stays on the board. Premium does not hide listings." },
    { icon: "link", title: "Apply is the paid step", text: `Apply is ${monthly}. You continue on the company site.` },
    { icon: "mail", title: "One Tuesday email", text: "A free account gets one email on Tuesday." },
    { icon: "filter", title: "Instant matches", text: "Premium sends instant matches from saved filters. Those matches stop when the membership ends." },
  ];

  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-10">
        <div className="text-center">
          <h1 className="cp-premium-title mx-auto max-w-4xl">CareersPal&apos;s price for a careful check</h1>
          <div className="mt-6 flex flex-col items-center gap-2">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {FACES.map((fill) => (
                  <Face key={fill} fill={fill} />
                ))}
              </div>
              <Stars />
            </div>
            <p className="text-sm text-white/80">Steadily more popular with candidates.</p>
          </div>
        </div>
        <div className="mt-10">
          <PremiumPlanChoices from="upgrade" layout="offer" checkoutOpen={checkoutOpen} />
        </div>
        <div className="mt-4 flex justify-center">
          <UpgradeManageLink />
        </div>
        <section className="mt-16" aria-label="What Premium is">
          <h2 className="text-center text-2xl font-semibold tracking-tight text-white">What Premium is</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {facts.map((item) => (
              <li key={item.title} className="cp-premium-fact rounded-lg px-5 py-5 text-left">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#0D9488] bg-[#0F766E]/20 text-[#6ee7b7]">
                  <Mark name={item.icon} />
                </div>
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="mx-auto mt-16 max-w-2xl" aria-label="FAQ">
          <h2 className="text-center text-2xl font-semibold tracking-tight text-white">FAQ</h2>
          <div className="mt-6 divide-y divide-white/15 border-y border-white/15">
            {[
              { q: "Is the board open without Premium?", a: "Yes. Every live role is on the board." },
              { q: "What does Apply cost?", a: `Apply is ${monthly}.` },
              { q: "What does a free account get?", a: "One email on Tuesday, and one saved search." },
              {
                q: "What does Premium add?",
                a: `Premium is ${monthly} a month or ${yearly} a year. It sends instant matches from saved filters, and it lets you save more than one search. Those matches stop when the membership ends.`,
              },
            ].map((item) => (
              <details key={item.q} className="group py-3">
                <summary className="cursor-pointer text-sm font-semibold text-white">{item.q}</summary>
                <p className="mt-2 text-sm leading-6 text-white/75">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
