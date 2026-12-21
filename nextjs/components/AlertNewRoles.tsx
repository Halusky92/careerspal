"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import type { AlertRole } from "../lib/headerBell";
import type { Job } from "../types";
import NewJobsTable from "./NewJobsTable";

export default function AlertNewRoles({ kind }: { kind: "jobs" | "companies" }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { accessToken, loading } = useSupabaseAuth();
  const [roles, setRoles] = useState<AlertRole[] | null>(null);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const active = params.get("alert") === "new";

  useEffect(() => {
    if (!active || loading || !accessToken) return;
    void authFetch("/api/alerts/inbox", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        if (!response.ok) {
          setRoles([]);
          setJobs([]);
          return;
        }
        const data = (await response.json()) as { roles?: AlertRole[]; jobs?: Job[] };
        setRoles(data.roles || []);
        setJobs(data.jobs || []);
      })
      .catch(() => {
        setRoles([]);
        setJobs([]);
      });
  }, [active, accessToken, loading]);

  if (!active) return null;
  const allowed = new Set(
    (roles || []).filter((role) => (kind === "companies" ? role.source === "company" : true)).map((role) => role.id),
  );
  const visible = roles == null || jobs == null ? null : jobs.filter((job) => allowed.has(job.id));
  const close = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("alert");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname || "/jobs");
  };
  return <NewJobsTable jobs={visible} onClose={close} placement="page" />;
}
