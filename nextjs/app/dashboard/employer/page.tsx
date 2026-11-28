"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import EmployerDashboard from "../../../components/EmployerDashboard";
import { useSupabaseAuth } from "../../../components/Providers";

const EmployerDashboardPage = () => {
  const router = useRouter();
  const { profile, loading: authLoading } = useSupabaseAuth();

  useEffect(() => {
    try {
      if (authLoading) return;
      if (!profile?.email) {
        router.replace("/auth");
        return;
      }
      if (profile.role !== "employer" && profile.role !== "admin") {
        router.replace("/dashboard/candidate");
      }
    } catch {
      router.replace("/auth");
    }
  }, [authLoading, profile, router]);

  if (authLoading || !profile?.email || (profile.role !== "employer" && profile.role !== "admin")) {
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
