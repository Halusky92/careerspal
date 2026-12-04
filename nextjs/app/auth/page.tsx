"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Auth from "../../components/Auth";
import { useSupabaseAuth } from "../../components/Providers";
import { authFetch } from "../../lib/authFetch";
import { hasPendingPosting, postingOwnerKey } from "../../lib/postingSession";
import { handoffPendingApplyAfterLogin, peekPendingApply } from "../../lib/applyGate";
import { trackJobApply } from "../../lib/trackJobEvent";
import { syncAccessCookie } from "../../lib/sessionCookieClient";

const AuthPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, accessToken, loading, refreshProfile } = useSupabaseAuth();
  const roleParam = searchParams.get("role");
  const fromParam = searchParams.get("from");
  const desiredRole = roleParam === "employer" || roleParam === "candidate" ? roleParam : null;
  const desiredFrom = fromParam && fromParam.startsWith("/") ? fromParam : null;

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

    syncRoleAndRedirect();
    return () => {
      isActive = false;
    };
  }, [router, accessToken, loading, profile, refreshProfile, desiredRole, desiredFrom, user?.id]);

  const stage = "relative flex min-h-[calc(100vh-4.5rem)] items-center justify-center bg-[#1b1730] bg-cover bg-center px-4 py-12";
  const photo = {
    backgroundImage: "linear-gradient(to bottom, rgba(22,16,40,0.28), rgba(22,16,40,0.38)), url(/auth-city-dusk.jpg)",
  };

  if (loading) {
    return (
      <div className={stage} style={photo}>
        <p className="text-sm text-white/80">Checking session…</p>
      </div>
    );
  }

  return (
    <div className={stage} style={photo}>
      <Auth />
    </div>
  );
};

export default AuthPage;
