"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import CompassPopup from "./CompassPopup";
import { useSupabaseAuth } from "./Providers";
import { useSignupPrompt } from "./SignupPromptProvider";
import { trackFunnel, trackFunnelOnce } from "../lib/funnelTrack";
import { applySignupPromptPrefill, signupPromptFromPath } from "../lib/signupPrompt";
import {
  compassPopupCompletionPath,
  compassPopupMayShow,
  compassPopupPage,
  compassPopupScrollReached,
  compassPopupSeenRecently,
  compassPopupStartedRecently,
  markCompassPopupSeen,
  markCompassPopupStarted,
  readCompassPopupSeenAt,
  type CompassPopupPage,
} from "../lib/compassPopup";

/** Survives React Strict Mode remounts in the same page load. */
let heldOpenPage: CompassPopupPage | null = null;

export default function CompassPopupHost() {
  const pathname = usePathname() || "/";
  const { accessToken, user, profile, loading } = useSupabaseAuth();
  const { promptOpen, entry } = useSignupPrompt();
  const signedIn = Boolean(accessToken || user || profile?.email);
  const page = compassPopupPage(pathname);
  const [open, setOpen] = useState(false);
  const [activeMs, setActiveMs] = useState(0);
  const [scrolledEnough, setScrolledEnough] = useState(false);
  const shown = useRef(false);
  const pageRef = useRef<CompassPopupPage | null>(page);

  useEffect(() => {
    pageRef.current = page;
    if (heldOpenPage && heldOpenPage !== page) heldOpenPage = null;
    shown.current = heldOpenPage === page;
    setOpen(heldOpenPage === page);
    setActiveMs(0);
    setScrolledEnough(false);
  }, [page, pathname]);

  useEffect(() => {
    if (!page) return;
    let elapsed = 0;
    let last = Date.now();
    let visible = document.visibilityState === "visible";
    const readScroll = () => {
      setScrolledEnough(
        compassPopupScrollReached({
          scrollY: window.scrollY,
          innerHeight: window.innerHeight,
          scrollHeight: document.documentElement.scrollHeight,
        }),
      );
    };
    const tick = () => {
      const now = Date.now();
      if (visible) elapsed += now - last;
      last = now;
      setActiveMs(elapsed);
    };
    const onVisibility = () => {
      tick();
      visible = document.visibilityState === "visible";
    };
    readScroll();
    const timer = window.setInterval(tick, 250);
    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", readScroll);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", readScroll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [page, pathname]);

  useEffect(() => {
    if (!compassPopupCompletionPath(pathname)) return;
    if (!compassPopupStartedRecently()) return;
    trackFunnelOnce("compass_popup_complete", { from: "compass_popup" });
  }, [pathname]);

  const seenRecently = compassPopupSeenRecently(readCompassPopupSeenAt()) && heldOpenPage !== page;
  const mayShow = compassPopupMayShow({
    page,
    authLoading: loading,
    signedIn,
    signupPromptOpen: promptOpen,
    seenRecently,
    activeMs,
    scrolledEnough,
  });

  useEffect(() => {
    if (heldOpenPage === page && page && !loading && !signedIn && !promptOpen) {
      shown.current = true;
      setOpen(true);
      return;
    }
    if (!mayShow || !page || shown.current) return;
    shown.current = true;
    heldOpenPage = page;
    markCompassPopupSeen();
    setOpen(true);
    trackFunnel("compass_popup_view", { from: page });
  }, [loading, mayShow, page, promptOpen, signedIn]);

  useEffect(() => {
    if (!open) return;
    if (loading || signedIn || promptOpen || !page) setOpen(false);
  }, [loading, open, page, promptOpen, signedIn]);

  const closePopup = useCallback(() => {
    heldOpenPage = null;
    setOpen(false);
    markCompassPopupSeen();
    trackFunnel("compass_popup_close", { from: pageRef.current || "job" });
  }, []);

  const findMatches = useCallback(() => {
    const current = pageRef.current;
    heldOpenPage = null;
    setOpen(false);
    markCompassPopupSeen();
    markCompassPopupStarted();
    trackFunnel("compass_popup_click", { from: current || "job" });
    trackFunnel("signup_started", { from: "compass_popup" });
    const prefill = entry || (current ? signupPromptFromPath(window.location.pathname) : null);
    if (prefill) applySignupPromptPrefill(prefill);
  }, [entry]);

  if (!open || !page || promptOpen) return null;

  return <CompassPopup page={page} onClose={closePopup} onFindMatches={findMatches} />;
}
