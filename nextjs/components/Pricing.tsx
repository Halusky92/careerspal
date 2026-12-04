import React from "react";
import { PlanType } from "../types";
import { PLAN_PRICES } from "../lib/plans";

interface PricingProps {
  onSelectPlan: (type: PlanType, price: number) => void;
}

const PLANS: {
  type: PlanType;
  name: string;
  price: number;
  points: string[];
  action: string;
}[] = [
  {
    type: "Standard",
    name: "Standard",
    price: PLAN_PRICES.standard,
    points: [
      "On the public board for 30 days after review",
      "Candidates apply on your link",
      "Views, apply clicks, and where they came from",
    ],
    action: "Get started",
  },
  {
    type: "Featured Pro",
    name: "Featured Pro",
    price: PLAN_PRICES.pro,
    points: [
      "Everything on Standard",
      "Featured zone above the list for 30 days",
      "Featured label on the listing",
    ],
    action: "Get started",
  },
  {
    type: "Elite Managed",
    name: "Elite",
    price: PLAN_PRICES.elite,
    points: [
      "Everything on Featured Pro",
      "Sits above Featured in that zone for 30 days",
      "Elite label on the listing",
    ],
    action: "Get started",
  },
];

const PROOF = [
  { title: "Reviewed before publish", text: "Salary, scope, and a working apply link are checked before a listing goes live." },
  { title: "30 days on the board", text: "After review the listing stays on the public board for 30 days." },
  { title: "Apply on your link", text: "Candidates leave CareersPal and apply on your page." },
  { title: "Views and apply clicks", text: "The listing shows views, apply clicks, and where they came from." },
];

export default function Pricing({ onSelectPlan }: PricingProps) {
  return (
    <div className="bg-[#E4E1EE]">
      <section className="bg-[#2A2344] px-4 pb-28 pt-14 text-center text-white sm:pt-16">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Hire <span className="text-indigo-300">RevOps</span> talent
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-indigo-100/80">
          Post → review → the public board. Candidates apply on your link. Prices in USD.
        </p>
      </section>

      <div className="mx-auto -mt-16 max-w-5xl px-4 pb-8">
        <div className="grid items-stretch gap-5 sm:grid-cols-3">
          {PLANS.map((plan) => (
            <article
              key={plan.type}
              className="flex h-full flex-col rounded-lg border border-[#c8c2dc] bg-white p-6 shadow-sm transition duration-150 hover:-translate-y-1 hover:border-indigo-400 hover:shadow-[0_16px_36px_rgba(42,35,68,0.12)]"
            >
              <h2 className="text-center text-lg font-semibold text-slate-900">{plan.name}</h2>
              <p className="mt-3 text-center text-4xl font-semibold tracking-tight text-slate-900">
                ${plan.price}
                <span className="ml-1 text-sm font-medium text-slate-500">/ 30 days</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-sm leading-5 text-slate-700">
                {plan.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <span className="mt-0.5 text-indigo-600" aria-hidden>
                      ✓
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onSelectPlan(plan.type, plan.price)}
                className="mt-8 h-11 w-full rounded-md bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {plan.action}
              </button>
            </article>
          ))}
        </div>
      </div>

      <section className="mx-auto grid max-w-5xl gap-6 px-4 pb-16 sm:grid-cols-2 lg:grid-cols-4">
        {PROOF.map((item) => (
          <div key={item.title} className="text-center">
            <p className="text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">{item.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
