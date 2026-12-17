import PremiumFacts from "../../components/PremiumFacts";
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

const FACES = ["/upgrade-faces/woman-glasses.jpg", "/upgrade-faces/woman.jpg", "/upgrade-faces/man.jpg"];

function Face({ src }: { src: string }) {
  return <img src={src} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-[#282241]" />;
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

export default function UpgradePage() {
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);

  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-10">
        <div className="text-center">
          <h1 className="cp-premium-title mx-auto max-w-4xl">CareersPal&apos;s price for a careful check</h1>
          <div className="mt-6 flex flex-col items-center gap-2">
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {FACES.map((src, index) => (
                  <Face key={index} src={src} />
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
        <PremiumFacts className="mt-16" />
        <section className="mx-auto mt-16 max-w-2xl" aria-label="FAQ">
          <h2 className="text-center text-2xl font-semibold tracking-tight text-white">FAQ</h2>
          <div className="mt-6 divide-y divide-white/15 border-y border-white/15">
            {[
              { q: "Is the board open without Premium?", a: "Yes. Every live role is on the board." },
              {
                q: "What does Premium cost?",
                a: `You buy Premium for ${monthly} a month or ${yearly} a year. The price is in US dollars.`,
              },
              { q: "Where is Apply?", a: "Apply is on the company site. With an upgrade, Apply opens." },
              { q: "What does a free account get?", a: "One email on Tuesday, and one saved search." },
              {
                q: "What does Premium add?",
                a: `Premium is ${monthly} a month or ${yearly} a year. The price is in US dollars, and instant matches from saved filters go out until the membership ends. You can save more than one search. The board lists Operations roles worldwide, and it stays open.`,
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
