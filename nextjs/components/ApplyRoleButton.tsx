"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { useSignupPrompt } from "./SignupPromptProvider";
import { openCandidateApply, PREMIUM_APPLY_NOTE } from "../lib/candidateApply";
import { resolveBoardTier, type BoardTier } from "../lib/boardAccess";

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
  const router = useRouter();
  const { accessToken, profile, loading } = useSupabaseAuth();
  const { openPrompt } = useSignupPrompt();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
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
    if (!accessToken && openPrompt()) return;
    setBusy(true);
    setNotice("");
    void openCandidateApply({
      jobId,
      accessToken,
      navigate: (href) => router.push(href),
      onNotice: setNotice,
    }).finally(() => setBusy(false));
  };

  return (
    <span className={wrapClassName || "inline-flex flex-col items-end gap-1"} onClick={(event) => event.stopPropagation()}>
      {note && showNote ? <span className="text-[11px] font-medium leading-4 text-slate-600">{PREMIUM_APPLY_NOTE}</span> : null}
      <button type="button" onClick={onClick} disabled={busy} className={className}>
        {label}
      </button>
      {notice ? <span className="max-w-[16rem] text-right text-[11px] font-medium leading-4 text-slate-600">{notice}</span> : null}
    </span>
  );
}
