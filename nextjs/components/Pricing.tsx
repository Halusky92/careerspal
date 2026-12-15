import React from "react";
import { PlanType } from "../types";
import { PLAN_PRICES, PLAN_PRICE_LINE } from "../lib/plans";

interface PricingProps {
  onSelectPlan: (type: PlanType, price: number) => void;
}

const Pricing: React.FC<PricingProps> = ({ onSelectPlan }) => {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-8">
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Post a role on the board</h1>
        <p className="mt-1 text-sm text-white/80">Post → review → the public board. Candidates apply on your link. Prices in USD.</p>
        <p className="mt-2 text-sm text-white/70">{PLAN_PRICE_LINE}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="flex flex-col rounded-2xl border border-[#e4dff2] bg-white p-5 text-slate-900">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-teal-800">Start pack</p>
          <h2 className="mt-1 text-base font-semibold text-slate-900">First listing</h2>
          <p className="mt-2 text-3xl font-semibold text-slate-950">
            Free <span className="text-sm font-medium text-slate-500">/ 1 Standard</span>
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700 flex-1">
            <li>The same Standard listing, free once</li>
            <li>On the public board for 30 days after review</li>
            <li>Your apply link, views, and apply clicks</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Standard", PLAN_PRICES.startPack)}
            className="mt-4 h-11 rounded-xl bg-teal-600 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Use Start pack
          </button>
        </div>

        <div className="flex flex-col rounded-2xl border border-[#e4dff2] bg-white p-5 text-slate-900">
          <h2 className="text-base font-semibold text-slate-900">Standard</h2>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            ${PLAN_PRICES.standard} <span className="text-sm font-medium text-slate-500">/ 30 days</span>
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700 flex-1">
            <li>On the public board for 30 days after review</li>
            <li>Your apply link</li>
            <li>Views, apply clicks, and where they came from</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Standard", PLAN_PRICES.standard)}
            className="mt-4 h-11 rounded-xl border border-[#c8c2dc] text-sm font-semibold text-slate-800 hover:bg-white"
          >
            Select Standard
          </button>
        </div>

        <div className="flex flex-col rounded-2xl border border-white/25 bg-[#191629] p-5 text-white sm:col-span-2 lg:col-span-1">
          <h2 className="text-base font-semibold">Featured Pro</h2>
          <p className="mt-2 text-3xl font-semibold">
            ${PLAN_PRICES.pro} <span className="text-sm font-medium text-white/70">/ 30 days</span>
          </p>
          <ul className="mt-3 flex-1 space-y-1.5 text-sm text-white/85">
            <li>Everything on Standard</li>
            <li>Featured zone above the list for 30 days</li>
            <li>Pro label on the listing</li>
          </ul>
          <button
            type="button"
            onClick={() => onSelectPlan("Featured Pro", PLAN_PRICES.pro)}
            className="mt-4 h-11 rounded-xl bg-white text-sm font-semibold text-[#282241] hover:bg-[#fffdf8]"
          >
            Select Pro
          </button>
        </div>
      </div>
    </div>
  );
};

export default Pricing;
