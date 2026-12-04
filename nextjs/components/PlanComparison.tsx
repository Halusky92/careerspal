"use client";

import PremiumPlanChoices from "./PremiumPlanChoices";
import { BOARD_PREMIUM_PRICE, BOARD_PREMIUM_YEARLY_PRICE, formatPremiumUsd } from "../lib/boardAccess";

type PlanId = "guest" | "account" | "premium";

const CARDS: {
  id: PlanId;
  title: string;
  price: string;
  note: string;
  lines: { ok: boolean; text: string }[];
}[] = [
  {
    id: "guest",
    title: "Free",
    price: "$0",
    note: "",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: false, text: "Saved search" },
      { ok: false, text: "Tuesday and Friday email" },
      { ok: false, text: "First 24 hours" },
    ],
  },
  {
    id: "account",
    title: "Free Account",
    price: "$0",
    note: "",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: true, text: "One saved search" },
      { ok: true, text: "Tuesday and Friday email" },
      { ok: false, text: "First 24 hours" },
    ],
  },
  {
    id: "premium",
    title: "Premium",
    price: formatPremiumUsd(BOARD_PREMIUM_PRICE),
    note: " / month",
    lines: [
      { ok: true, text: "Public board" },
      { ok: true, text: "Search and filters" },
      { ok: true, text: "Apply on the company site" },
      { ok: true, text: "More than one saved search" },
      { ok: true, text: "Email after each search" },
      { ok: true, text: "First 24 hours" },
    ],
  },
];

export default function PlanComparison({
  current = "guest",
  onCreateAccount,
  memberName,
}: {
  current?: PlanId;
  onCreateAccount?: () => void;
  memberName?: string | null;
}) {
  if (current === "premium") {
    const greeting = (memberName || "").trim() || "Your Premium account";
    const owned = [
      { title: "First 24 hours", text: "New roles as soon as they are published." },
      { title: "Email after each search", text: "When a saved search matches." },
      { title: "More than one search", text: "Keep a separate search for each kind of role." },
    ];
    return (
      <section className="overflow-hidden rounded-2xl bg-slate-950 text-white">
        <div className="border-b border-white/10 px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">Premium</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{greeting}</h3>
          <p className="mt-1 text-sm text-slate-300">Premium is active.</p>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-3">
          {owned.map((item) => (
            <li key={item.title} className="border-t border-white/10 px-5 py-4 sm:border-l sm:border-t-0 first:sm:border-l-0">
              <p className="text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 text-xs leading-5 text-slate-300">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {CARDS.map((card) => {
        const premium = card.id === "premium";
        const yours = current !== "guest" && current === card.id;
        return (
          <article
            key={card.id}
            className={`flex flex-col rounded-2xl border p-5 ${premium ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white"}`}
          >
            <h3 className="text-base font-semibold">{card.title}</h3>
            {yours ? <p className={`text-[11px] font-medium ${premium ? "text-indigo-100" : "text-indigo-700"}`}>Your plan</p> : null}
            <ul className="mt-3 flex-1 space-y-1.5 text-sm">
              {card.lines.map((line) => (
                <li key={line.text} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className={line.ok ? (premium ? "text-white" : "text-emerald-600") : premium ? "text-red-200" : "text-red-600"}
                  >
                    {line.ok ? "✓" : "×"}
                  </span>
                  <span className={premium ? "text-indigo-50" : "text-slate-700"}>{line.text}</span>
                </li>
              ))}
            </ul>
            {premium ? (
              <div className="mt-5 space-y-1">
                <p className="text-white">
                  <span className="text-3xl font-semibold tracking-tight">{formatPremiumUsd(BOARD_PREMIUM_PRICE)}</span>
                  <span className="text-base font-medium text-indigo-200"> / month</span>
                </p>
                <p className="text-white">
                  <span className="text-3xl font-semibold tracking-tight">{formatPremiumUsd(BOARD_PREMIUM_YEARLY_PRICE)}</span>
                  <span className="text-base font-medium text-indigo-200"> / year</span>
                </p>
              </div>
            ) : (
              <p className="mt-5 text-3xl font-semibold tracking-tight">
                {card.price}
                {card.note ? <span className="text-base font-medium text-slate-500">{card.note}</span> : null}
              </p>
            )}
            {card.id === "account" && current === "guest" && onCreateAccount ? (
              <button type="button" onClick={onCreateAccount} className="mt-4 h-10 w-full rounded-lg bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700">
                Create account
              </button>
            ) : null}
            {premium ? <PremiumPlanChoices from="home_card" layout="priced" tone="inverse" columns={1} className="mt-4" /> : null}
          </article>
        );
      })}
    </div>
  );
}
