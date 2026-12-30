"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { useSupabaseAuth } from "./Providers";
import { openCandidateApply, PREMIUM_APPLY_NOTE } from "../lib/candidateApply";
import { resolveBoardTier, type BoardTier } from "../lib/boardAccess";

export const APPLY_BUTTON_FEEDBACK =
  "cursor-pointer transition duration-100 ease-out active:scale-[0.96] active:brightness-90";

export default function ApplyRoleButton({
  jobId,
  className,
  wrapClassName,
  children = "Apply",
  tier,
  note = true,
}: {
  jobId: string;
  className?: string;
  wrapClassName?: string;
  children?: ReactNode;
  tier?: BoardTier | null;
  /** Cards leave this off. The click still opens the paywall. */
  note?: boolean;
}) {
  const { accessToken, profile, loading } = useSupabaseAuth();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState(false);
  const [continueApply, setContinueApply] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setContinueApply(params.get("continue") === "1");
  }, []);

  const known =
    tier ||
    resolveBoardTier({
      signedIn: Boolean(accessToken),
      role: profile?.role,
      premiumUntil: profile?.premiumUntil,
    });
  const showNote = continueApply ? false : tier ? tier !== "paid" : loading || known !== "paid";
  const label = continueApply ? "Continue to employer" : children;

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy || !jobId) return;
    setHeld(true);
    setBusy(true);
    setNotice("");
    void openCandidateApply({
      jobId,
      accessToken,
      onNotice: setNotice,
    }).finally(() => {
      setBusy(false);
      setHeld(false);
    });
  };

  return (
    <span className={wrapClassName || "inline-flex flex-col items-end gap-1"} onClick={(event) => event.stopPropagation()}>
      {note && showNote ? <span className="text-[11px] font-medium leading-4 text-slate-600">{PREMIUM_APPLY_NOTE}</span> : null}
      <button
        type="button"
        onClick={onClick}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => {
          if (!busy) setHeld(false);
        }}
        onPointerLeave={() => {
          if (!busy) setHeld(false);
        }}
        aria-busy={busy}
        className={`${className || ""} ${APPLY_BUTTON_FEEDBACK} ${held || busy ? "scale-[0.96] brightness-90 ring-2 ring-white/70" : ""}`.trim()}
      >
        {busy ? "Opening…" : label}
      </button>
      {notice ? <span className="max-w-[16rem] text-right text-[11px] font-medium leading-4 text-slate-600">{notice}</span> : null}
    </span>
  );
}
