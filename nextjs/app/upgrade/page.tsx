import PremiumApplyRoleFromUrl from "../../components/PremiumApplyRoleFromUrl";
import PremiumFeatureContext from "../../components/PremiumFeatureContext";
import PremiumFacts from "../../components/PremiumFacts";
import PremiumPlanChoices from "../../components/PremiumPlanChoices";
import PremiumPlanCompare from "../../components/PremiumPlanCompare";
import PremiumSalesBenefits from "../../components/PremiumSalesBenefits";
import PremiumSalesIntro from "../../components/PremiumSalesIntro";
import UpgradeManageLink from "../../components/UpgradeManageLink";
import {
  formatPremiumUsd,
  premiumCheckoutOpen,
  resolvePremiumStripeKey,
} from "../../lib/boardAccess";
import { activePremiumCatalog } from "../../lib/premiumCatalog";
import { premiumFeature, premiumJobId, premiumUpgradePath } from "../../lib/premiumApplyJob";
import { loadPremiumApplyRole } from "../../lib/premiumApplyJobLoad";

export const revalidate = 300;

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UpgradePage({ searchParams }: PageProps) {
  const checkoutOpen = premiumCheckoutOpen(undefined, resolvePremiumStripeKey());
  const catalog = activePremiumCatalog();
  const monthly = formatPremiumUsd((catalog.plans.month?.unitAmount || 1199) / 100);
  const yearly = formatPremiumUsd((catalog.plans.year?.unitAmount || 7499) / 100);
  const query = (await searchParams) || {};
  const rawJobId = Array.isArray(query.jobId) ? query.jobId[0] : query.jobId;
  const rawFeature = Array.isArray(query.feature) ? query.feature[0] : query.feature;
  const jobId = premiumJobId(rawJobId);
  const feature = premiumFeature(rawFeature) || (jobId ? "apply" : "");
  const applyRole = jobId ? await loadPremiumApplyRole(jobId) : null;
  const upgradePath = premiumUpgradePath(jobId, feature);

  return (
    <div className="bg-[#282241]">
      <div className="mx-auto max-w-5xl px-4 pb-20 pt-8">
        <PremiumApplyRoleFromUrl initial={applyRole} />
        <PremiumFeatureContext initial={feature} />
        <PremiumSalesIntro
          heading="Your next career move starts with instant alerts and Apply."
          subheading="Get instant alerts and apply directly."
          faces
        />
        <PremiumSalesBenefits className="mt-6" />
        <div className="mt-6">
          <PremiumPlanChoices
            from="upgrade"
            layout="upgrade"
            checkoutOpen={checkoutOpen}
            signInFrom={upgradePath}
            cancelTo={upgradePath}
            initialPlans={[
              { interval: "month", unitAmount: catalog.plans.month?.unitAmount || 1199 },
              { interval: "year", unitAmount: catalog.plans.year?.unitAmount || 7499 },
            ]}
          />
        </div>
        <PremiumPlanCompare className="mt-10" premiumPrice={`${monthly}/month`} />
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
                a: `Premium is ${monthly} a month or ${yearly} a year. The price is in US dollars, and instant matches from saved filters go out until the membership ends. You can save one search. The board lists Operations roles worldwide, and it stays open.`,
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
