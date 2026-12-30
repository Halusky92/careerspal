"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import { authFetch } from "@/lib/authFetch";
import {
  AUTH_SESSION_TIMEOUT_MESSAGE,
  AUTH_SESSION_TIMEOUT_MS,
  shouldSignOutAfterProfileFailure,
  withTimeout,
} from "@/lib/authBoot";
import { bindPostingSessionOwner, clearUnscopedPostingSession, hasPendingPosting, postingOwnerKey } from "@/lib/postingSession";
import { trackFunnel } from "../lib/funnelTrack";
import { compassPopupStartedRecently } from "../lib/compassPopup";
import { shouldSyncSession } from "@/lib/authSession";
import { authLandingUrl } from "@/lib/authHandoff";
import { pushCompassSearchTab } from "../lib/searchTabsSync";
import {
  isSessionMirrorReady,
  markSessionMirrorReady,
  peekSyncedSessionToken,
  syncAccessCookie,
} from "@/lib/sessionCookieClient";

type Profile = {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  role?: string | null;
  isOnboarded?: boolean | null;
  createdAt?: string | null;
  premiumUntil?: string | null;
  subscriptionStatus?: string | null;
  hasPostedJob?: boolean;
};

type AuthRole = "candidate" | "employer";

type AuthRedirectOptions = { role?: AuthRole; from?: string | null };

type AuthContextValue = {
  user: User | null;
  profile: Profile | null;
  accessToken: string | null;
  loading: boolean;
  sessionError: string | null;
  retrySessionCheck: () => void;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: (options?: AuthRedirectOptions) => Promise<void>;
  signInWithEmail: (email: string, options?: AuthRedirectOptions) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const useSupabaseAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useSupabaseAuth must be used within Providers.");
  }
  return context;
};

type ProvidersProps = {
  children: React.ReactNode;
};

const Providers = ({ children }: ProvidersProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [bootNonce, setBootNonce] = useState(0);

  const maybeContinuePendingAuthFlow = useCallback(async (userId?: string | null, token?: string | null) => {
    if (typeof window === "undefined") return;
    try {
      const path = window.location.pathname || "/";
      // Only auto-navigate when we unexpectedly landed on the homepage.
      if (path !== "/") return;

      const stored =
        window.sessionStorage.getItem("cp_auth_from") || window.localStorage.getItem("cp_auth_from");
      const owner = postingOwnerKey(userId);
      const hasPending = hasPendingPosting(owner);
      const safeFrom = stored && stored.startsWith("/") ? stored : null;
      const target = safeFrom || (hasPending ? "/checkout" : null);
      if (!target) return;

      if (token) await syncAccessCookie(token);
      window.sessionStorage.removeItem("cp_auth_from");
      window.localStorage.removeItem("cp_auth_from");
      window.location.replace(target);
    } catch {
      // ignore
    }
  }, []);

  const fetchProfile = useCallback(
    async (token: string | null) => {
      if (!token) {
        setProfile(null);
        return;
      }
      const response = await authFetch(
        "/api/account",
        { signal: AbortSignal.timeout(AUTH_SESSION_TIMEOUT_MS) },
        token,
      );
      if (!response.ok) {
        setProfile(null);
        return;
      }
      const data = (await response.json()) as { user?: Profile | null };
      setProfile(data.user || null);
    },
    [],
  );

  useEffect(() => {
    let isActive = true;
    const finishSignedOut = () => {
      setUser(null);
      setAccessToken(null);
      setProfile(null);
    };
    const init = async () => {
      try {
        const { data, error } = await withTimeout(supabase.auth.getSession(), AUTH_SESSION_TIMEOUT_MS);
        if (error?.message?.toLowerCase().includes("refresh token")) {
          await supabase.auth.signOut();
          if (!isActive) return;
          finishSignedOut();
          setSessionError(null);
          return;
        }
        if (error) {
          if (!isActive) return;
          finishSignedOut();
          setSessionError(AUTH_SESSION_TIMEOUT_MESSAGE);
          return;
        }
        if (!isActive) return;
        const session = data.session;
        const restoredToken = session?.access_token ?? null;
        setUser(session?.user ?? null);
        setAccessToken(restoredToken);
        try {
          await fetchProfile(restoredToken);
        } catch {
          if (!isActive) return;
          setProfile(null);
          // A slow or aborted /api/account is not a sign-out when a session was restored.
          if (shouldSignOutAfterProfileFailure(restoredToken)) {
            finishSignedOut();
          }
          setSessionError(AUTH_SESSION_TIMEOUT_MESSAGE);
          return;
        }
        // If OAuth/magic-link redirect landed on home, continue flow.
        if (session?.access_token) {
          await maybeContinuePendingAuthFlow(session.user?.id, session.access_token);
        }
        if (!isActive) return;
        setSessionError(null);
      } catch {
        if (!isActive) return;
        finishSignedOut();
        setSessionError(AUTH_SESSION_TIMEOUT_MESSAGE);
      } finally {
        if (isActive) setLoading(false);
      }
    };
    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!isActive) return;
      try {
        setUser(session?.user ?? null);
        setAccessToken(session?.access_token ?? null);
        await fetchProfile(session?.access_token ?? null);
        if (_event === "SIGNED_IN" && session?.access_token) {
          await maybeContinuePendingAuthFlow(session.user?.id, session.access_token);
          try {
            const confirmedAt = Date.parse(session.user?.email_confirmed_at || "");
            const confirmedNow = Number.isFinite(confirmedAt) && Date.now() - confirmedAt < 24 * 60 * 60 * 1000;
            const key = `cp_signup_${session.user?.id || ""}`;
            if (confirmedNow && session.user?.id && typeof window !== "undefined" && !window.localStorage.getItem(key)) {
              window.localStorage.setItem(key, "1");
              trackFunnel("signup_completed");
              if (compassPopupStartedRecently()) {
                trackFunnel("compass_popup_signup", { from: "compass_popup" });
              }
            }
          } catch {
            // ignore
          }
        }
        if (!isActive) return;
        if (session?.access_token) setSessionError(null);
      } catch {
        if (!isActive) return;
        setProfile(null);
      } finally {
        if (isActive) setLoading(false);
      }
    });

    return () => {
      isActive = false;
      subscription.unsubscribe();
    };
  }, [bootNonce, fetchProfile, maybeContinuePendingAuthFlow]);

  useEffect(() => {
    if (loading || !accessToken) return;
    void pushCompassSearchTab(accessToken);
  }, [accessToken, loading]);

  useEffect(() => {
    if (loading) return;
    const action = shouldSyncSession({
      loading,
      token: accessToken,
      synced: peekSyncedSessionToken(),
      initialized: isSessionMirrorReady(),
    });
    markSessionMirrorReady();
    if (action === "skip") return;
    // Login redirects await the same shared request before leaving the page.
    void syncAccessCookie(accessToken);
  }, [accessToken, loading]);

  const refreshProfile = useCallback(async () => {
    await fetchProfile(accessToken);
  }, [accessToken, fetchProfile]);

  const retrySessionCheck = useCallback(() => {
    setSessionError(null);
    setLoading(true);
    setBootNonce((value) => value + 1);
  }, []);

  const buildRedirect = useCallback((options?: AuthRedirectOptions) => {
    return authLandingUrl(window.location.origin, options?.from, options?.role);
  }, []);

  const signInWithGoogle = useCallback(
    async (options?: AuthRedirectOptions) => {
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: buildRedirect(options) },
      });
    },
    [buildRedirect],
  );

  const signInWithEmail = useCallback(
    async (email: string, options?: AuthRedirectOptions) => {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: buildRedirect(options) },
      });
      if (error) {
        return { error: error.message };
      }
      return {};
    },
    [buildRedirect],
  );

  useEffect(() => {
    bindPostingSessionOwner(postingOwnerKey(user?.id, profile?.email));
  }, [user?.id, profile?.email]);

  const signOut = useCallback(async () => {
    clearUnscopedPostingSession();
    bindPostingSessionOwner("guest");
    await supabase.auth.signOut();
    await syncAccessCookie(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile,
      accessToken,
      loading,
      sessionError,
      retrySessionCheck,
      refreshProfile,
      signInWithGoogle,
      signInWithEmail,
      signOut,
    }),
    [accessToken, loading, profile, refreshProfile, retrySessionCheck, sessionError, signInWithGoogle, signInWithEmail, signOut, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default Providers;
