import React from "react";
import { PlanType } from "../types";
import { PLAN_PRICES, PLAN_PRICE_LINE } from "../lib/plans";

interface PricingProps {
  onSelectPlan: (type: PlanType, price: number) => void;
}

function Check({ gold = false }: { gold?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${gold ? "text-[#E5D69E]" : "text-[#0F766E]"}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3.5 8.2 6.4 11.1 12.5 4.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const Pricing: React.FC<PricingProps> = ({ onSelectPlan }) => {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">Post a role on the board</h1>
        <p className="mt-3 text-sm text-white/80">Post → review → the public board. Candidates apply on your link. Prices in USD.</p>
        <p className="mt-2 text-sm text-white/70">{PLAN_PRICE_LINE}</p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex h-full flex-col rounded-2xl border border-[#D5CDE3] bg-[#F1EEF7] p-5 text-[#231F33]">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0F766E]">Start pack</p>
          <h2 className="mt-1 text-lg font-semibold text-[#231F33]">First listing</h2>
          <p className="mt-3 text-5xl font-bold tracking-tight text-[#231F33]">
            Free <span className="text-base font-medium text-[#5F5A6B]">/ 1 Standard</span>
          </p>
          <ul className="mt-4 flex-1 space-y-2 text-sm text-[#231F33]">
            <li className="flex items-start gap-2"><Check />The same Standard listing, free once</li>
            <li className="flex items-start gap-2"><Check />On the public board for 30 days after review</li>
            <li className="flex items-start gap-2"><Check />Your apply link, views, and apply clicks</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Standard", PLAN_PRICES.startPack)}
            className="mt-6 h-11 rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488]"
          >
            Use Start pack
          </button>
        </div>

        <div className="flex h-full flex-col rounded-2xl border border-[#D5CDE3] bg-[#E9E5F0] p-5 text-[#231F33]">
          <h2 className="text-lg font-semibold text-[#231F33]">Standard</h2>
          <p className="mt-3 text-5xl font-bold tracking-tight text-[#231F33]">
            ${PLAN_PRICES.standard} <span className="text-base font-medium text-[#5F5A6B]">/ 30 days</span>
          </p>
          <ul className="mt-4 flex-1 space-y-2 text-sm text-[#231F33]">
            <li className="flex items-start gap-2"><Check />On the public board for 30 days after review</li>
            <li className="flex items-start gap-2"><Check />Your apply link</li>
            <li className="flex items-start gap-2"><Check />Views, apply clicks, and where they came from</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Standard", PLAN_PRICES.standard)}
            className="mt-6 h-11 rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488]"
          >
            Select Standard
          </button>
        </div>

        <div className="flex h-full flex-col rounded-2xl border border-[#BDA66B] bg-[#191629] p-5 text-[#E5D69E] sm:col-span-2 lg:col-span-1">
          <h2 className="text-lg font-semibold text-[#E5D69E]">Featured Pro</h2>
          <p className="mt-3 text-5xl font-bold tracking-tight text-[#E5D69E]">
            ${PLAN_PRICES.pro} <span className="text-base font-medium text-[#E5D69E]/80">/ 30 days</span>
          </p>
          <ul className="mt-4 flex-1 space-y-2 text-sm text-[#E5D69E]">
            <li className="flex items-start gap-2"><Check gold />Everything on Standard</li>
            <li className="flex items-start gap-2"><Check gold />Featured zone above the list for 30 days</li>
            <li className="flex items-start gap-2"><Check gold />Pro label on the listing</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Featured Pro", PLAN_PRICES.pro)}
            className="mt-6 h-11 rounded-xl bg-[#E9E5F0] text-sm font-semibold text-[#191629] hover:bg-[#F1EEF7]"
          >
            Select Pro
          </button>
        </div>
      </div>
    </div>
  );
};

export default Pricing;
