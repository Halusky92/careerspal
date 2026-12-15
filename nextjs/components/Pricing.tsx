"use client";

import { useState } from "react";
import { PlanType } from "../types";
import { PLAN_PRICES, PLAN_PRICE_LINE } from "../lib/plans";
import OfferLayout from "./OfferLayout";

interface PricingProps {
  onSelectPlan: (type: PlanType, price: number) => void;
}

type EmployerPlan = "free" | "standard" | "pro";

const CHOICE: Record<EmployerPlan, { type: PlanType; price: number; label: string }> = {
  free: { type: "Standard", price: PLAN_PRICES.startPack, label: "Use the free listing" },
  standard: { type: "Standard", price: PLAN_PRICES.standard, label: "Continue with Standard" },
  pro: { type: "Featured Pro", price: PLAN_PRICES.pro, label: "Continue with Featured Pro" },
};

function PriceCard({
  pressed,
  onPick,
  className,
  title,
  amount,
  cadence,
  tone,
}: {
  pressed: boolean;
  onPick: () => void;
  className: string;
  title: string;
  amount: string;
  cadence: string;
  tone: "dark" | "light";
}) {
  const muted = tone === "dark" ? "text-[#E5D69E]/80" : "text-[#5F5A6B]";
  const strong = tone === "dark" ? "text-[#E5D69E]" : "text-[#231F33]";
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onPick}
      className={`${className} flex min-h-40 w-full flex-col rounded-2xl border p-5 text-left ${pressed ? "outline outline-2 outline-offset-4 outline-white" : ""}`}
    >
      <h2 className={`text-lg font-semibold ${strong}`}>{title}</h2>
      <p className={`mt-4 text-5xl font-bold tracking-tight ${strong}`}>
        {amount} <span className={`text-base font-medium ${muted}`}>{cadence}</span>
      </p>
    </button>
  );
}

const Pricing: React.FC<PricingProps> = ({ onSelectPlan }) => {
  const [plan, setPlan] = useState<EmployerPlan>("pro");
  const choice = CHOICE[plan];

  return (
    <OfferLayout
      title="Post a role on the board"
      lede="Post → review → the public board. Candidates apply on your link. Prices in USD."
      note={PLAN_PRICE_LINE}
      cards={
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-3">
          <PriceCard
            pressed={plan === "free"}
            onPick={() => setPlan("free")}
            className="cp-plan-free"
            title="First listing"
            amount="Free"
            cadence="/ 1 Standard"
            tone="light"
          />
          <PriceCard
            pressed={plan === "standard"}
            onPick={() => setPlan("standard")}
            className="cp-plan-standard"
            title="Standard"
            amount={`$${PLAN_PRICES.standard}`}
            cadence="/ 30 days"
            tone="light"
          />
          <PriceCard
            pressed={plan === "pro"}
            onPick={() => setPlan("pro")}
            className="cp-plan-pro"
            title="Featured Pro"
            amount={`$${PLAN_PRICES.pro}`}
            cadence="/ 30 days"
            tone="dark"
          />
        </div>
      }
      action={
        <button
          type="button"
          onClick={() => onSelectPlan(choice.type, choice.price)}
          className="inline-flex h-12 w-full max-w-md items-center justify-center rounded-xl bg-[#0D9488] px-6 text-sm font-semibold text-white hover:bg-[#0F766E]"
        >
          {choice.label}
        </button>
      }
      gridTitle="What a listing includes"
      items={[
        { icon: "clock", title: "Reviewed, then 30 days", text: "A listing is checked before it is published, then it stays on the public board for 30 days." },
        { icon: "link", title: "Your apply link", text: "Candidates apply on the link you provide." },
        { icon: "eye", title: "Views and apply clicks", text: "You can see views, apply clicks, and where they came from." },
        { icon: "board", title: "First listing is free", text: `The first Standard listing per company and account is free. After that, Standard is $${PLAN_PRICES.standard} for 30 days.` },
        { icon: "filter", title: "Featured Pro zone", text: `Featured Pro is $${PLAN_PRICES.pro} for 30 days. It stays in the zone above the regular list and shows a Pro label.` },
        { icon: "board", title: "Standard stays in the list", text: "A Standard listing is in the regular list. Featured Pro is the labeled zone above it." },
      ]}
      faqs={[
        { q: "How long is a listing on the board?", a: "30 days after it is reviewed and published." },
        { q: "Is the first listing free?", a: `The first Standard listing per company and account is free. After that, Standard is $${PLAN_PRICES.standard} / 30 days.` },
        { q: "What is Featured Pro?", a: `Featured Pro is $${PLAN_PRICES.pro} / 30 days. It stays in the zone above the regular list and shows a Pro label.` },
        { q: "Is review a timed promise?", a: "A listing is reviewed before it is published. That review is not a timed promise." },
      ]}
    />
  );
};

export default Pricing;
