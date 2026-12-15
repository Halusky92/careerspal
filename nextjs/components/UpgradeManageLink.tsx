"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";

function subscriberFrom(profile: { premiumUntil?: string | null; subscriptionStatus?: string | null; role?: string | null } | null) {
  if (!profile || profile.role === "admin") return false;
  const status = profile.subscriptionStatus || "";
  const until = profile.premiumUntil ? Date.parse(profile.premiumUntil) : 0;
  return status === "active" || status === "trialing" || status === "past_due" || (Number.isFinite(until) && until > Date.now());
}

/** Shown only after the profile arrives. It does not hold the Premium page. */
export default function UpgradeManageLink() {
  const router = useRouter();
  const { accessToken, profile, loading } = useSupabaseAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (loading || !subscriberFrom(profile)) return error ? <p className="mt-3 text-sm text-rose-200">{error}</p> : null;

  const openPortal = async () => {
    if (!accessToken) {
      router.push(`/auth?from=${encodeURIComponent("/upgrade")}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await authFetch("/api/stripe/portal", { method: "POST" }, accessToken);
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error || "Open billing in your account settings after the first payment.");
        setBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Billing portal is not available.");
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" disabled={busy} onClick={() => void openPortal()} className="mt-2 text-sm font-medium text-[#6ee7b7] disabled:opacity-50">
        Manage subscription
      </button>
      {error ? <p className="mt-3 text-sm text-rose-200">{error}</p> : null}
    </>
  );
}
