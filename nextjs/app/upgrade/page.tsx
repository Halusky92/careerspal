import OfferLayout from "../../components/OfferLayout";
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

export default function UpgradePage() {
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const yearly = formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE);

  return (
    <div className="bg-[#282241]">
      <OfferLayout
        title="Premium"
        lede={`Every live role is on the board. Apply is ${monthly}. A free account gets one email on Tuesday.`}
        cards={
          <PremiumPlanChoices from="upgrade" layout="offer" checkoutOpen={checkoutOpen} />
        }
        action={<UpgradeManageLink />}
        gridTitle="What Premium is"
        items={[
          { icon: "board", title: "The whole board is open", text: "Every live role stays on the board. Premium does not hide listings." },
          { icon: "link", title: "Apply is the paid step", text: `Apply is ${monthly}. You continue on the company site.` },
          { icon: "mail", title: "One Tuesday email", text: "A free account gets one email on Tuesday." },
          { icon: "filter", title: "Instant matches", text: "Premium sends instant matches from saved filters." },
          { icon: "clock", title: "While the membership lasts", text: "Those matches stop when the membership ends." },
          { icon: "eye", title: "More than one saved search", text: "A free account keeps one saved search. Premium keeps more than one." },
        ]}
        faqs={[
          { q: "Is the board open without Premium?", a: "Yes. Every live role is on the board." },
          { q: "What does Apply cost?", a: `Apply is ${monthly}.` },
          { q: "What does a free account get?", a: "One email on Tuesday, and one saved search." },
          {
            q: "What does Premium add?",
            a: `Premium is ${monthly} a month or ${yearly} a year. It sends instant matches from saved filters, and it lets you save more than one search. Those matches stop when the membership ends.`,
          },
        ]}
      />
    </div>
  );
}
