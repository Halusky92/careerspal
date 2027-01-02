"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Job } from "../types";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import AlertJobsBell from "./AlertJobsBell";
import {
  alertBellTarget,
  mergeAlertSeen,
  mergeBellSeen,
  normalizeSeenIds,
  paymentBellListing,
  seenIdsAfterBellOpen,
  visibleAlertJobs,
  type AlertRole,
  type GatewayPayment,
} from "../lib/headerBell";

const ALERT_SEEN_KEY = "cp_alert_bell_seen";
const ALERT_CLEARED_KEY = "cp_alert_bell_cleared";
const ALERT_BELL_SYNC = "cp-alert-bell-sync";

function seenStorageKey(email: string) {
  return `cp_admin_payments_seen:${email.trim().toLowerCase()}`;
}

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
    window.dispatchEvent(new Event(ALERT_BELL_SYNC));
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
  const [ready, setReady] = useState(false);
  const [payments, setPayments] = useState<GatewayPayment[]>([]);
  const [seenPayments, setSeenPayments] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<{ items: GatewayPayment[]; emptyNotice: boolean } | null>(null);
  const [roles, setRoles] = useState<AlertRole[]>([]);
  const [cards, setCards] = useState<Job[] | null>(null);
  const [alertOn, setAlertOn] = useState(false);
  const [seenRoles, setSeenRoles] = useState<string[]>([]);
  const [clearedRoles, setClearedRoles] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const armed = useRef(false);
  const admin = profile?.role === "admin";
  const email = profile?.email || "";

  useEffect(() => {
    const sync = () => {
      setSeenRoles(readIds(ALERT_SEEN_KEY));
      setClearedRoles(readIds(ALERT_CLEARED_KEY));
    };
    sync();
    window.addEventListener(ALERT_BELL_SYNC, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ALERT_BELL_SYNC, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (loading || !accessToken || !email) return;
    if (admin) {
      let cancelled = false;
      setReady(false);
      void authFetch("/api/admin/payments", { cache: "no-store" }, accessToken)
        .then(async (response) => {
          if (!response.ok || cancelled) return;
          const data = (await response.json()) as { payments?: GatewayPayment[]; seenIds?: unknown };
          if (cancelled) return;
          const serverSeen = normalizeSeenIds(data.seenIds);
          setPayments(data.payments || []);
          setSeenPayments(mergeBellSeen(serverSeen, normalizeSeenIds(readIds(seenStorageKey(email)))));
          setReady(true);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }
    void authFetch("/api/alerts/inbox", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        if (!response.ok) {
          setCards([]);
          return;
        }
        const data = (await response.json()) as { alertOn?: boolean; roles?: AlertRole[]; jobs?: Job[] };
        setAlertOn(Boolean(data.alertOn));
        setRoles(data.roles || []);
        setCards(Array.isArray(data.jobs) ? data.jobs : []);
      })
      .catch(() => setCards([]));
  }, [accessToken, admin, email, loading]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const markOpened = (current: GatewayPayment[], seen: string[]) => {
    const listing = paymentBellListing(current, seen);
    setSnapshot(listing);
    const next = seenIdsAfterBellOpen(current, seen);
    setSeenPayments(next);
    if (email) writeIds(seenStorageKey(email), normalizeSeenIds(next));
    const added = next.filter((id) => !seen.includes(id));
    if (!added.length || !accessToken) return;
    void authFetch(
      "/api/admin/payments",
      {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: added }),
      },
      accessToken,
    ).catch(() => undefined);
  };

  useEffect(() => {
    if (!open) {
      armed.current = false;
      return;
    }
    if (!admin || !ready || armed.current) return;
    armed.current = true;
    markOpened(payments, seenPayments);
    // markOpened is recreated each render. This runs once per open, after payments have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, open, payments, ready, seenPayments]);

  if (loading || !profile?.email) return null;

  if (admin) {
    const unseen = paymentBellListing(payments, seenPayments).items;
    const showList = Boolean(snapshot && (snapshot.items.length > 0 || snapshot.emptyNotice));
    return (
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white hover:bg-white/10"
          aria-label="New payments"
          aria-expanded={open}
          onClick={() => {
            if (open) {
              setOpen(false);
              return;
            }
            setSnapshot(null);
            if (ready) {
              armed.current = true;
              markOpened(payments, seenPayments);
            }
            setOpen(true);
          }}
        >
          <BellIcon />
          <Count value={unseen.length} />
        </button>
        {open ? (
          <div className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-[#D5CDE3] bg-[#F8F7FC] p-2 text-sm text-[#231F33] shadow-lg">
            {showList ? (
              <>
                <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">New payments</p>
                {snapshot && snapshot.items.length === 0 ? (
                  <p className="px-2 py-2 text-[#5F5A6B]">No new payments.</p>
                ) : (
                  <ul>
                    {snapshot?.items.map((payment) => (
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
              </>
            ) : null}
            <Link href="/dashboard/admin?tab=pricing" className="block px-2 py-2 text-xs font-medium text-[#0F766E]" onClick={() => setOpen(false)}>
              Open Pricing
            </Link>
          </div>
        ) : null}
      </div>
    );
  }

  const visibleRoles = visibleAlertJobs(roles, clearedRoles);
  const visibleCards = cards == null ? null : visibleAlertJobs(cards, clearedRoles);
  const bell = alertBellTarget({ alertOn, roles: visibleRoles, seenIds: seenRoles });
  if (!bell.show) return null;
  const markRoleRead = (jobId: string) => {
    if (!jobId || seenRoles.includes(jobId)) return;
    const ids = mergeAlertSeen(seenRoles, [jobId]);
    setSeenRoles(ids);
    writeIds(ALERT_SEEN_KEY, ids);
  };
  const markRolesSeen = () => {
    const ids = mergeAlertSeen(
      seenRoles,
      visibleRoles.map((role) => role.id),
    );
    setSeenRoles(ids);
    writeIds(ALERT_SEEN_KEY, ids);
  };
  const clearRoles = () => {
    const ids = mergeAlertSeen(
      clearedRoles,
      visibleRoles.map((role) => role.id),
    );
    setClearedRoles(ids);
    writeIds(ALERT_CLEARED_KEY, ids);
    markRolesSeen();
  };
  return (
    <AlertJobsBell
      count={bell.count}
      jobs={visibleCards}
      seenIds={seenRoles}
      onMarkRead={markRoleRead}
      onMarkSeen={markRolesSeen}
      onClear={clearRoles}
    />
  );
}
