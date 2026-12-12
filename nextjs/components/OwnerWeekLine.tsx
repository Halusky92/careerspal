"use client";

import { useEffect, useState } from "react";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";

type Metric = {
  key: string;
  label: string;
  display: string;
  missing: boolean;
  detail: string;
};

type Row = {
  windowLabel: string;
  note: string;
  metrics: Metric[];
};

export default function OwnerWeekLine() {
  const { accessToken, profile, loading } = useSupabaseAuth();
  const [row, setRow] = useState<Row | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (loading || profile?.role !== "admin" || !accessToken) return;
    let cancel = false;
    authFetch("/api/admin/owner-week", {}, accessToken)
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        return (await response.json()) as Row;
      })
      .then((data) => {
        if (!cancel) setRow(data);
      })
      .catch(() => {
        if (!cancel) setFailed(true);
      });
    return () => {
      cancel = true;
    };
  }, [accessToken, loading, profile?.role]);

  if (profile?.role !== "admin") return null;

  return (
    <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-3" aria-label="Owner week">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Owner week</p>
      <p className="mt-1 text-sm text-slate-700">{row?.windowLabel || (failed ? "This week could not be read." : "Reading this week…")}</p>
      {failed ? (
        <p className="mt-2 text-sm text-slate-600">Missing. The weekly figures were not loaded.</p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(row?.metrics || ["Visits", "Registrations", "Confirmed alerts", "Paying subscribers", "Churn", "MRR"].map((label) => ({
            key: label,
            label,
            display: "…",
            missing: true,
            detail: "",
          }))).map((item) => (
            <div key={item.key} className="rounded-lg bg-slate-50 px-2 py-2">
              <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{item.label}</dt>
              <dd className={`mt-1 text-lg font-semibold tabular-nums ${item.missing && item.display !== "…" ? "text-slate-500" : "text-slate-950"}`}>
                {item.display}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {row ? (
        <ul className="mt-3 space-y-1 text-xs leading-5 text-slate-500">
          {row.metrics.map((item) => (
            <li key={`${item.key}-detail`}>
              <span className="font-medium text-slate-700">{item.label}.</span> {item.detail}
            </li>
          ))}
          <li>{row.note}</li>
        </ul>
      ) : null}
    </section>
  );
}
