"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { alertBellTarget, type AlertRole, type GatewayPayment } from "../lib/headerBell";

const PAYMENT_SEEN_KEY = "cp_admin_payments_seen";
const ALERT_SEEN_KEY = "cp_alert_bell_seen";

function readIds(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids.slice(-200)));
  } catch {
    // The count can stay until storage is available.
  }
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 7H3s3 0 3-7" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}

function Count({ value }: { value: number }) {
  if (value < 1) return null;
  return (
    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold leading-none text-white">
      {value > 9 ? "9+" : value}
    </span>
  );
}

export default function HeaderBell() {
  const { profile, accessToken, loading } = useSupabaseAuth();
  const [open, setOpen] = useState(false);
  const [payments, setPayments] = useState<GatewayPayment[]>([]);
  const [seenPayments, setSeenPayments] = useState<string[]>([]);
  const [listed, setListed] = useState<GatewayPayment[]>([]);
  const [roles, setRoles] = useState<AlertRole[]>([]);
  const [alertOn, setAlertOn] = useState(false);
  const [seenRoles, setSeenRoles] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const admin = profile?.role === "admin";

  useEffect(() => {
    setSeenPayments(readIds(PAYMENT_SEEN_KEY));
    setSeenRoles(readIds(ALERT_SEEN_KEY));
  }, []);

  useEffect(() => {
    if (loading || !accessToken || !profile?.email) return;
    if (admin) {
      void authFetch("/api/admin/payments", { cache: "no-store" }, accessToken)
        .then(async (response) => {
          if (!response.ok) return;
          const data = (await response.json()) as { payments?: GatewayPayment[] };
          setPayments(data.payments || []);
        })
        .catch(() => undefined);
      return;
    }
    void authFetch("/api/alerts/inbox", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { alertOn?: boolean; roles?: AlertRole[] };
        setAlertOn(Boolean(data.alertOn));
        setRoles(data.roles || []);
      })
      .catch(() => undefined);
  }, [accessToken, admin, loading, profile?.email]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  if (loading || !profile?.email) return null;

  if (admin) {
    const unseen = payments.filter((payment) => !seenPayments.includes(payment.id));
    return (
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:bg-white/10"
          aria-label="New payments"
          aria-expanded={open}
          onClick={() => {
            const next = payments.filter((payment) => !seenPayments.includes(payment.id));
            setListed(next);
            setOpen((value) => !value);
            if (!open && next.length) {
              const ids = [...seenPayments, ...next.map((payment) => payment.id)];
              setSeenPayments(ids);
              writeIds(PAYMENT_SEEN_KEY, ids);
            }
          }}
        >
          <BellIcon />
          <Count value={unseen.length} />
        </button>
        {open ? (
          <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] p-2 text-sm text-[#231F33] shadow-lg">
            <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">New payments</p>
            {listed.length === 0 ? (
              <p className="px-2 py-2 text-[#5F5A6B]">No new payments.</p>
            ) : (
              <ul>
                {listed.map((payment) => (
                  <li key={payment.id}>
                    <Link
                      href={`/dashboard/admin?tab=pricing&payment=${encodeURIComponent(payment.id)}`}
                      className="block rounded-lg px-2 py-2 hover:bg-[#F1EEF7]"
                      onClick={() => setOpen(false)}
                    >
                      <span className="font-medium">{payment.who || payment.email || "Payer name is not stored."}</span>
                      <span className="mt-0.5 block text-xs text-[#5F5A6B]">
                        {payment.kind}
                        {payment.amount ? ` · ${payment.amount}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/dashboard/admin?tab=pricing" className="block px-2 py-2 text-xs font-medium text-[#0F766E]" onClick={() => setOpen(false)}>
              Open Pricing
            </Link>
          </div>
        ) : null}
      </div>
    );
  }

  const bell = alertBellTarget({ alertOn, roles, seenIds: seenRoles });
  if (!bell.show || !bell.href) return null;
  return (
    <Link
      href={bell.href}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:bg-white/10"
      aria-label={`${bell.count} new roles`}
      onClick={() => {
        const ids = [...seenRoles, ...roles.map((role) => role.id)];
        setSeenRoles(ids);
        writeIds(ALERT_SEEN_KEY, ids);
      }}
    >
      <BellIcon />
      <Count value={bell.count} />
    </Link>
  );
}
