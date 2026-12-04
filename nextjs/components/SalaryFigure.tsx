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
      <div className="inline-flex rounded-md bg-slate-100 p-0.5 text-xs font-medium text-slate-600">
        {(["year", "month", "hour"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setUnit(item)}
            className={`h-7 rounded px-2.5 capitalize ${unit === item ? "bg-white text-slate-900 shadow-sm" : ""}`}
          >
            {item}
          </button>
        ))}
      </div>
      <p className="mt-3 text-4xl font-semibold tabular-nums tracking-tight text-slate-900">{money(shown)}</p>
      <p className="mt-1 text-sm text-slate-500">{label}</p>
      {unit !== "year" ? (
        <p className="mt-2 text-xs text-slate-500">Restated from the yearly midpoint. Not a rate the employer posted.</p>
      ) : null}
    </div>
  );
}
