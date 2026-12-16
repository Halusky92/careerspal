"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import type { GatewayPayment } from "../lib/headerBell";

function whenLabel(value: string) {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value || "When is not stored.";
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function line(label: string, value: string, missing: string) {
  return (
    <p className="text-sm text-slate-700">
      <span className="text-slate-500">{label}: </span>
      {value || missing}
    </p>
  );
}

export default function AdminPricingTab() {
  const { accessToken } = useSupabaseAuth();
  const params = useSearchParams();
  const selected = params.get("payment") || "";
  const [payments, setPayments] = useState<GatewayPayment[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!accessToken) return;
    void authFetch("/api/admin/payments", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        const data = (await response.json()) as { payments?: GatewayPayment[]; error?: string };
        if (!response.ok) {
          setError(data.error || "Payments could not be read.");
          setPayments([]);
          return;
        }
        setPayments(data.payments || []);
      })
      .catch(() => {
        setError("Payments could not be read.");
        setPayments([]);
      });
  }, [accessToken]);

  const open = payments?.find((payment) => payment.id === selected) || null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-900">Pricing</p>
      <p className="mt-1 text-xs text-slate-500">Payments stored from Stripe. A field that was not saved is named here.</p>
      {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
      {payments == null ? <p className="mt-3 text-sm text-slate-500">Loading payments…</p> : null}
      {payments && payments.length === 0 && !error ? (
        <p className="mt-3 text-sm text-slate-500">No gateway payments are stored yet.</p>
      ) : null}
      {open ? (
        <div className="mt-4 rounded-xl border border-[#0D9488] bg-[#F8F7FC] p-3">
          <p className="text-sm font-medium text-slate-900">{open.kind}</p>
          {line("Who", open.who, "Payer name is not stored.")}
          {line("Email", open.email, "Payer email is not stored.")}
          {line("When", whenLabel(open.when), "When is not stored.")}
          {line("Address", open.address || "", "Payer address is not stored.")}
          {line("Amount", open.amount, "Amount is not stored.")}
          {line("Status", open.status, "Status is not stored.")}
          {open.sessionId ? <p className="text-sm text-slate-700"><span className="text-slate-500">Stripe reference: </span>{open.sessionId}</p> : null}
          {open.absent.length ? <p className="mt-2 text-xs text-slate-500">Not stored: {open.absent.join(", ")}.</p> : null}
        </div>
      ) : null}
      {payments && payments.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
          {payments.map((payment) => (
            <li key={payment.id}>
              <a
                href={`/dashboard/admin?tab=pricing&payment=${encodeURIComponent(payment.id)}`}
                className={`flex items-start justify-between gap-3 py-3 text-sm ${payment.id === selected ? "text-slate-900" : "text-slate-700"}`}
              >
                <span>
                  <span className="font-medium">{payment.who || payment.email || "Payer name is not stored."}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {payment.kind} · {whenLabel(payment.when)}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium text-slate-900">{payment.amount || "Amount is not stored."}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
