"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import AdminDashboard from "../../../components/AdminDashboard";
import { useSupabaseAuth } from "../../../components/Providers";

const AdminDashboardPage = () => {
  const router = useRouter();
  const { profile, loading: authLoading, signOut } = useSupabaseAuth();

  useEffect(() => {
    try {
      if (authLoading) return;
      if (!profile?.email) {
        router.replace("/auth");
        return;
      }
      if (profile.role !== "admin") {
        router.replace("/auth");
      }
    } catch {
      router.replace("/auth");
    }
  }, [authLoading, profile, router]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <div className="inline-flex items-center gap-3 text-[#BDB7CD] font-medium">
          <span className="h-3 w-3 rounded-full bg-[#0F766E] animate-pulse"></span>
          Loading admin console...
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto px-4 py-24 text-center text-[#BDB7CD]">Loading admin console...</div>
      }
    >
      <AdminDashboard
        onLogout={() => {
          void signOut().then(() => router.push("/"));
        }}
      />
    </Suspense>
  );
};

export default AdminDashboardPage;
