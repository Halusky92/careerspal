"use client";

import { useEffect, useState } from "react";
import PremiumApplyRoleCard from "./PremiumApplyRole";
import { rememberApplyRole } from "../lib/candidateApply";
import { premiumApplyRoleFromJob, premiumJobId, type PremiumApplyRole } from "../lib/premiumApplyJob";
import type { Job } from "../types";

export default function PremiumApplyRoleFromUrl({ initial = null }: { initial?: PremiumApplyRole | null }) {
  const [role, setRole] = useState<PremiumApplyRole | null>(initial);

  useEffect(() => {
    const jobId = premiumJobId(new URLSearchParams(window.location.search).get("jobId"));
    if (!jobId) return;
    rememberApplyRole(jobId);
    if (initial?.id === jobId) return;
    let cancelled = false;
    const readJob = async (url: string) => {
      const response = await fetch(url, { headers: { accept: "application/json" } });
      if (!response.ok) return null;
      return (await response.json()) as { job?: Job };
    };
    void (async () => {
      try {
        const local = await readJob(`/api/jobs/${encodeURIComponent(jobId)}`);
        if (!cancelled) setRole(premiumApplyRoleFromJob(local?.job) || initial);
      } catch {
        if (!cancelled && !initial) setRole(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initial]);

  if (!role) return null;
  return <PremiumApplyRoleCard role={role} />;
}
