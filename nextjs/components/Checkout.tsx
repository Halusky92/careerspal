"use client";


import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from "next/navigation";
import { Job } from '../types';
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import { PLAN_PRICES } from "../lib/plans";
import { postingOwnerKey, readPostingItem, writePostingItem } from "../lib/postingSession";
import type { ListingScreenIssue } from "./PostJob";
import { trackPublicEvent } from "../lib/publicEvents";

interface CheckoutProps {
  jobData: Job | null;
  jobId?: string;
  onSuccess: () => void;
  onCancel: () => void;
}

const Checkout: React.FC<CheckoutProps> = ({ jobData, jobId, onSuccess, onCancel }) => {
  const router = useRouter();
  const [step, setStep] = useState<'form' | 'processing' | 'success'>('form');
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<ListingScreenIssue[]>([]);
  const { user, accessToken, profile, loading: authLoading, refreshProfile } = useSupabaseAuth();
  const owner = postingOwnerKey(user?.id, profile?.email);
  const [ownershipRecoveryAttempted, setOwnershipRecoveryAttempted] = useState(false);
  const [overridePrice, setOverridePrice] = useState<number | null>(null);
  const price = overridePrice ?? jobData?.plan?.price ?? PLAN_PRICES.standard;
  const planName = jobData?.plan?.type || 'Standard';
  const formatPrice = (value: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
  const storagePlanPrice = Number.isFinite(price) ? Math.max(0, Math.round(price)) : PLAN_PRICES.standard;

  const authRedirectUrl = useMemo(() => {
    const from = jobId ? `/checkout?jobId=${encodeURIComponent(jobId)}` : "/checkout";
    return `/auth?role=employer&from=${encodeURIComponent(from)}`;
  }, [jobId]);

  useEffect(() => {
    try {
      const raw = readPostingItem("cp_test_plan_price", owner);
      if (!raw) return;
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0 && parsed < 1) {
        setOverridePrice(parsed);
      }
    } catch {
      // ignore
    }
  }, [owner]);

  if (!jobData) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <h2 className="mb-4 text-2xl font-bold text-white">Missing job details</h2>
        <p className="mb-8 font-medium text-white/70">Please return and complete the job submission first.</p>
        <button onClick={onCancel} className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-semibold">
          Back to Form
        </button>
      </div>
    );
  }

  const handlePay = async () => {
    if (authLoading) {
      setError("Preparing session…");
      setStep("form");
      return;
    }

    const hasAccess = Boolean(accessToken);
    if (!hasAccess) {
      router.push(authRedirectUrl);
      return;
    }

    // If user is signed in but role is not employer/admin (or profile not loaded yet),
    // upgrade role to employer so they can create/pay for a listing.
    const currentRole = profile?.role || null;
    const roleOk = currentRole === "employer" || currentRole === "admin";
    if (!roleOk) {
      try {
        const roleResp = await authFetch(
          "/api/account/role",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "employer" }),
          },
          accessToken,
        );
        if (!roleResp.ok) {
          setError("Please sign in as an employer to continue.");
          setStep("form");
          return;
        }
        await refreshProfile();
      } catch {
        router.push(authRedirectUrl);
        return;
      }
    }

    setError(null);
    setIssues([]);
    setStep('processing');

    try {
      const readJson = async <T,>(response: Response): Promise<T | null> => {
        const text = await response.text();
        if (!text) return null;
        try {
          return JSON.parse(text) as T;
        } catch {
          return { error: text } as T;
        }
      };
      let adminInternalPlan = false;
      try {
        adminInternalPlan = readPostingItem("cp_admin_internal_plan", owner) === "1";
      } catch {
        adminInternalPlan = false;
      }
      let effectiveJobId = jobId;
      if (!effectiveJobId && jobData?.id && !jobData.id.startsWith("local-")) {
        effectiveJobId = jobData.id;
      }

      if (!effectiveJobId) {
        if (!accessToken) {
          router.push(authRedirectUrl);
          return;
        }
        const createResponse = await authFetch(
          "/api/employer/jobs",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...jobData,
              plan: jobData?.plan ? { ...jobData.plan, price: storagePlanPrice } : jobData?.plan,
              planPrice: storagePlanPrice,
              status: jobData?.status || "draft",
            }),
          },
          accessToken,
        );
        const created = (await readJson<{ job?: Job; error?: string }>(createResponse)) || {};
        if (!createResponse.ok || !created.job?.id) {
          setError(created.error || "Failed to create the listing.");
          setStep("form");
          return;
        }
        effectiveJobId = created.job.id;
        try {
          writePostingItem("cp_pending_job_id", owner, effectiveJobId);
        } catch {
          // ignore
        }
      }

      if (storagePlanPrice === 0 && planName === "Standard") {
        const submit = await authFetch(
          `/api/employer/jobs/${effectiveJobId}/submit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ screenToken: readPostingItem("cp_screen_token", owner) || null }),
          },
          accessToken,
        );
        const submitPayload = (await readJson<{
          error?: string;
          issues?: ListingScreenIssue[];
          slug?: string;
          jobId?: string;
        }>(submit)) || {};
        if (submit.ok) {
          router.push("/dashboard/employer");
          return;
        }
        if (submitPayload.issues?.length) {
          setIssues(submitPayload.issues);
          setError(submitPayload.error || "This listing does not meet the board bar yet.");
          setStep("form");
          return;
        }
      }

      const response = await authFetch(
        "/api/stripe/checkout",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobId: effectiveJobId,
            price,
            planName,
            adminInternalPlan,
            screenToken: readPostingItem("cp_screen_token", owner) || undefined,
          }),
        },
        accessToken,
      );
      const data = (await readJson<{ url?: string; error?: string; issues?: ListingScreenIssue[] }>(response)) || {};
      if (data.issues?.length) setIssues(data.issues);
      if (data?.url) {
        trackPublicEvent("checkout_started", "listing");
        window.location.href = data.url;
        return;
      }
      if (response.status === 401) {
        router.push(authRedirectUrl);
        return;
      }
      if (response.status === 403) {
        const message = data.error || "You don’t have permission to pay for this listing. Please resubmit the role.";
        const looksLikeOwnershipMismatch =
          message.toLowerCase().includes("different account") ||
          message.toLowerCase().includes("linked to a different account");

        // Recovery: if a stale/shared jobId is linked to a different account, recreate the listing under the
        // currently signed-in employer and retry checkout once.
        if (looksLikeOwnershipMismatch && !ownershipRecoveryAttempted && accessToken) {
          setOwnershipRecoveryAttempted(true);
          try {
            const createResponse = await authFetch(
              "/api/employer/jobs",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...jobData,
                  plan: jobData?.plan ? { ...jobData.plan, price: storagePlanPrice } : jobData?.plan,
                  planPrice: storagePlanPrice,
                  status: jobData?.status || "draft",
                }),
              },
              accessToken,
            );
            const created = (await readJson<{ job?: Job; error?: string }>(createResponse)) || {};
            if (!createResponse.ok || !created.job?.id) {
              setError(created.error || "Could not link the listing to your account. Please resubmit the role.");
              setStep("form");
              return;
            }
            const recoveredJobId = created.job.id;
            try {
              writePostingItem("cp_pending_job_id", owner, recoveredJobId);
            } catch {
              // ignore
            }

            const retryResponse = await authFetch(
              "/api/stripe/checkout",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  jobId: recoveredJobId,
                  price,
                  planName,
                  adminInternalPlan,
                  screenToken: readPostingItem("cp_screen_token", owner) || undefined,
                }),
              },
              accessToken,
            );
            const retryData = (await readJson<{ url?: string; error?: string; issues?: ListingScreenIssue[] }>(retryResponse)) || {};
            if (retryData.issues?.length) setIssues(retryData.issues);
            if (retryData?.url) {
              trackPublicEvent("checkout_started", "listing");
              window.location.href = retryData.url;
              return;
            }
            if (retryResponse.status === 401) {
              router.push(authRedirectUrl);
              return;
            }
            setError(retryData.error || `Failed to start checkout (status ${retryResponse.status}).`);
            setStep("form");
            return;
          } catch {
            setError("Could not link the listing to your account. Please resubmit the role.");
            setStep("form");
            return;
          }
        }

        setError(message);
        setStep("form");
        return;
      }
      setError(data.error || `Failed to start checkout (status ${response.status}).`);
      setStep("form");
    } catch {
      setError("Failed to start checkout.");
      setStep("form");
    }
  };

  if (step === 'success') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center animate-in zoom-in-95 duration-500">
        <div className="w-24 h-24 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-10 text-4xl shadow-xl">✓</div>
        <h1 className="mb-6 text-5xl font-bold tracking-tight text-white">Payment Successful!</h1>
        <p className="mb-2 text-lg font-medium text-white/80">The role &quot;{jobData?.title}&quot; has been successfully activated.</p>
        <p className="mb-12 text-sm font-medium text-white/70">Confirmation sent to your email. Your listing is now active on the board.</p>
        <button onClick={onSuccess} className="bg-indigo-600 text-white px-10 py-5 rounded-3xl font-semibold text-xl shadow-xl hover:scale-105 transition-all">Go to Dashboard</button>
      </div>
    );
  }

  if (step === 'processing') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center flex flex-col items-center animate-in fade-in">
        <div className="w-20 h-20 border-4 border-indigo-50 border-t-indigo-600 rounded-full animate-spin mb-10"></div>
        <h2 className="mb-4 text-3xl font-bold tracking-tight text-white">Processing Payment...</h2>
        <p className="text-xs font-medium uppercase tracking-wide text-white/70">Creating checkout session...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 animate-in fade-in slide-in-from-bottom-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-7 bg-white p-10 sm:p-14 rounded-[3.5rem] shadow-2xl border border-slate-50">
          <div className="flex items-center gap-4 mb-10">
            <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
            </div>
            <h2 className="text-3xl font-bold text-slate-900 tracking-tight leading-none">Checkout</h2>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Secure payment</p>
              <p className="mt-3 text-sm font-bold text-slate-700">
                You will complete payment securely on Stripe.
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handlePay}
                className="w-full bg-indigo-600 text-white font-semibold py-6 rounded-2xl hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all text-xl active:scale-[0.98]"
              >
                Continue to Stripe ({formatPrice(price)})
              </button>
              {(error || issues.length > 0) && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-800">
                  {error && <p className="font-semibold">{error}</p>}
                  {issues.length > 0 && (
                    <ul className="mt-2 list-disc pl-4 space-y-1">
                      {issues.map((issue) => (
                        <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
                      ))}
                    </ul>
                  )}
                  {jobId && (
                    <button
                      type="button"
                      className="mt-3 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
                      onClick={() => router.push(`/post-a-job?jobId=${encodeURIComponent(jobId)}`)}
                    >
                      Fix listing
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={onCancel}
                className="w-full text-slate-600 font-medium mt-6 hover:text-slate-900 transition-colors"
              >
                Cancel & Return
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-8 sticky top-28">
           <div className="bg-slate-900 p-10 rounded-[3.5rem] text-white shadow-2xl">
              <h3 className="text-xl font-bold mb-8 border-b border-white/10 pb-6">Order Summary</h3>
              <div className="space-y-6">
                 <div className="flex justify-between items-center">
                    <div>
                       <p className="font-semibold text-white">{jobData?.title || "New Listing"}</p>
                       <p className="text-[10px] text-slate-300 font-medium uppercase tracking-wide">
                         {price === 0 ? "Start pack · Standard" : `${planName} · 30-day listing · USD`}
                       </p>
                    </div>
                    <span className="font-semibold">{formatPrice(price)}</span>
                 </div>
                 <div className="pt-6 border-t border-white/10 flex justify-between items-center">
                    <span className="text-lg font-semibold uppercase tracking-wide text-slate-300">Total</span>
                    <span className="text-3xl font-bold text-indigo-400">{formatPrice(price)}</span>
                 </div>
              </div>
           </div>

           <div className="bg-white p-8 rounded-[2.5rem] flex items-start gap-4 border border-indigo-100 shadow-sm">
              <span className="text-2xl">🛡️</span>
              <p className="text-xs font-bold text-slate-500 leading-relaxed">
                 The listing is checked before payment. If the check fails, you get the reason and can fix it. After the check passes and payment succeeds, the listing goes live. You get email confirmation.
              </p>
           </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
