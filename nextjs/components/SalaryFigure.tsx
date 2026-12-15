"use client";

import { useState } from "react";

function money(amount: number) {
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: amount >= 100 ? 0 : 2 }).format(amount)}`;
}

export default function SalaryFigure({ yearly }: { yearly: number }) {
  const [unit, setUnit] = useState<"year" | "month" | "hour">("year");
  const shown = unit === "month" ? yearly / 12 : unit === "hour" ? yearly / 2080 : yearly;
  const label = unit === "month" ? "per month" : unit === "hour" ? "per hour" : "per year";
  return (
    <div>
      <div className="inline-flex rounded-md border border-[#E0D4AC] bg-[#EDE3C7] p-0.5 text-xs font-medium">
        {(["year", "month", "hour"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setUnit(item)}
            className={`h-7 rounded px-2.5 capitalize ${unit === item ? "bg-[#0F766E] text-white" : "bg-[#F5EDCF] text-[#29243B]"}`}
          >
            {item}
          </button>
        ))}
      </div>
      <p className="mt-3 text-4xl font-semibold tabular-nums tracking-tight text-[#29243B]">{money(shown)}</p>
      <p className="mt-1 text-sm text-[#706653]">{label}</p>
      {unit !== "year" ? (
        <p className="mt-2 text-xs text-[#706653]">Restated from the yearly midpoint. Not a rate the employer posted.</p>
      ) : null}
    </div>
  );
}
