"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Auth from "../../components/Auth";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { AUTH_SESSION_TIMEOUT_MESSAGE, AUTH_SESSION_TIMEOUT_MS } from "../../lib/authBoot";
import { hasPendingPosting, postingOwnerKey } from "../../lib/postingSession";
import { handoffPendingApplyAfterLogin, peekPendingApply } from "../../lib/applyGate";
import { trackJobApply } from "../../lib/trackJobEvent";
import { trackFunnelOnce } from "../../lib/funnelTrack";
import { syncAccessCookie } from "../../lib/sessionCookieClient";
import { warmPage } from "../../lib/warmPage";

const AuthPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, accessToken, loading, sessionError, retrySessionCheck, refreshProfile } = useSupabaseAuth();
  const roleParam = searchParams.get("role");
  const fromParam = searchParams.get("from");
  const desiredRole = roleParam === "employer" || roleParam === "candidate" ? roleParam : null;
  const desiredFrom = fromParam && fromParam.startsWith("/") ? fromParam : null;
  const [handoffTimedOut, setHandoffTimedOut] = useState(false);

  useEffect(() => {
    if (desiredFrom) warmPage(router, desiredFrom);
  }, [desiredFrom, router]);

  useEffect(() => {
    if (loading || user) return;
    trackFunnelOnce("signup_started", { from: "auth" });
  }, [loading, user]);

  useEffect(() => {
    let isActive = true;
    const syncRoleAndRedirect = async () => {
      if (loading) return;
      if (!profile?.email || !accessToken) return;
      // Protected pages read the cookie in middleware. Wait until the mirror
      // finishes, including its single retry, before leaving this page.
      await syncAccessCookie(accessToken);
      if (!isActive) return;
      const pending = peekPendingApply();
      if (pending) {
        trackJobApply(pending.jobId);
        handoffPendingApplyAfterLogin();
      }

      const email = profile.email.toLowerCase();
      if (email === "admin@careerspal.com" || profile.role === "admin") {
        if (desiredFrom && desiredFrom.startsWith("/dashboard/admin")) {
          router.replace(desiredFrom);
          return;
        }
        router.replace("/dashboard/admin?tab=review");
        return;
      }

      const currentRole = profile.role || "candidate";
      if (desiredRole === "employer" && currentRole === "candidate") {
        try {
          await authFetch(
            "/api/account/role",
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ role: "employer" }),
            },
            accessToken,
          );
          await refreshProfile();
        } catch {
          // keep current role
        }
      }

      const finalRole = desiredRole === "employer" ? "employer" : currentRole || "candidate";
      if (!isActive) return;
      let finalFrom: string | null = desiredFrom || pending?.returnTo || null;
      if (!finalFrom) {
        try {
          const stored = sessionStorage.getItem("cp_auth_from");
          const storedPersistent = localStorage.getItem("cp_auth_from");
          if (stored && stored.startsWith("/")) finalFrom = stored;
          if (!finalFrom && storedPersistent && storedPersistent.startsWith("/")) finalFrom = storedPersistent;
          if (!finalFrom) {
            const hasPending = hasPendingPosting(postingOwnerKey(user?.id, profile?.email));
            if (hasPending) finalFrom = "/post-a-job";
          }
        } catch {
          // ignore
        }
      }
      try {
        sessionStorage.removeItem("cp_auth_from");
        localStorage.removeItem("cp_auth_from");
      } catch {
        // ignore
      }

      if (finalFrom) {
        router.replace(finalFrom);
      } else {
        router.replace(finalRole === "employer" ? "/dashboard/employer" : "/account");
      }
    };

    void syncRoleAndRedirect();
    return () => {
      isActive = false;
    };
  }, [router, accessToken, loading, profile, refreshProfile, desiredRole, desiredFrom, user?.id]);

  const handingOff = Boolean(desiredFrom && accessToken && profile?.email);
  const stage = "relative flex min-h-[calc(100dvh-4.5rem)] items-center justify-center px-4 py-16";

  useEffect(() => {
    if (!handingOff) {
      setHandoffTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => setHandoffTimedOut(true), AUTH_SESSION_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [handingOff]);

  const showSessionError = Boolean(sessionError || handoffTimedOut);
  const showChecking = (loading || handingOff) && !showSessionError;

  return (
    <div className={stage}>
      <div className="pointer-events-none fixed inset-0" aria-hidden="true">
        <img src="/auth-skyline.jpg" alt="" className="h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-[#191629]/60" />
      </div>
      <div className="relative z-10 w-full">
        {showChecking ? (
          <p className="text-center text-sm text-white/80">Checking session…</p>
        ) : showSessionError ? (
          <div className="cp-auth-card mx-auto w-full max-w-[400px] rounded-2xl border border-[#D5CDE3] bg-[#F1EEF7] px-7 py-8 text-center text-[#231F33]">
            <p className="text-sm text-[#231F33]">{sessionError || AUTH_SESSION_TIMEOUT_MESSAGE}</p>
            <button
              type="button"
              onClick={() => {
                setHandoffTimedOut(false);
                retrySessionCheck();
              }}
              className="mt-5 h-11 w-full rounded-xl bg-[#0F766E] text-sm font-semibold text-white hover:bg-[#0D9488]"
            >
              Try again
            </button>
          </div>
        ) : (
          <Auth />
        )}
      </div>
    </div>
  );
};

export default AuthPage;
