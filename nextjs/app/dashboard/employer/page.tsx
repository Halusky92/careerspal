"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import EmployerDashboard from "../../../components/EmployerDashboard";
import { useSupabaseAuth } from "../../../components/Providers";

const EmployerDashboardPage = () => {
  const router = useRouter();
  const { profile, loading: authLoading, refreshProfile } = useSupabaseAuth();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!profile?.email) {
      router.replace("/auth");
      return;
    }
    let cancel = false;
    void refreshProfile().finally(() => {
      if (!cancel) setReady(true);
    });
    return () => {
      cancel = true;
    };
  }, [authLoading, profile?.email, refreshProfile, router]);

  useEffect(() => {
    if (!ready || authLoading || !profile?.email) return;
    if (profile.role === "admin" || profile.hasPostedJob) return;
    router.replace("/account");
  }, [authLoading, profile, ready, router]);

  if (!ready || authLoading || !profile?.email || (profile.role !== "admin" && !profile.hasPostedJob)) {
    return <div className="py-16 text-center text-sm text-slate-500">Opening your dashboard…</div>;
  }

  return (
    <EmployerDashboard
      onUpgrade={() => router.push("/pricing")}
      onPostJob={() => router.push("/post-a-job")}
    />
  );
};

export default EmployerDashboardPage;
