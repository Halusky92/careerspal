"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSupabaseAuth } from "./Providers";
import { authFetch } from "../lib/authFetch";
import type { AlertRole } from "../lib/headerBell";

export default function AlertNewRoles({ kind }: { kind: "jobs" | "companies" }) {
  const params = useSearchParams();
  const { accessToken, loading } = useSupabaseAuth();
  const [roles, setRoles] = useState<AlertRole[] | null>(null);
  const active = params.get("alert") === "new";

  useEffect(() => {
    if (!active || loading || !accessToken) return;
    void authFetch("/api/alerts/inbox", { cache: "no-store" }, accessToken)
      .then(async (response) => {
        if (!response.ok) {
          setRoles([]);
          return;
        }
        const data = (await response.json()) as { roles?: AlertRole[] };
        setRoles(data.roles || []);
      })
      .catch(() => setRoles([]));
  }, [active, accessToken, loading]);

  if (!active) return null;
  const visible = (roles || []).filter((role) => (kind === "companies" ? role.source === "company" : true));
  return (
    <section className="mx-auto mb-4 max-w-6xl rounded-xl border border-white/15 bg-[#191629] p-4 text-white">
      <h2 className="text-sm font-semibold">New roles</h2>
      {roles == null ? (
        <p className="mt-2 text-sm text-white/70">Loading the roles from your alerts.</p>
      ) : visible.length === 0 ? (
        <p className="mt-2 text-sm text-white/70">No new roles for the alerts you have on.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {visible.map((role) => (
            <li key={role.id} className="rounded-lg border border-white/10 px-3 py-2">
              <Link href={role.href} className="text-sm font-medium text-white hover:text-teal-100">
                {role.title}
              </Link>
              {role.company ? (
                <p className="text-xs text-white/70">
                  {role.companySlug ? (
                    <Link href={`/companies/${role.companySlug}`} className="hover:text-white">
                      {role.company}
                    </Link>
                  ) : (
                    role.company
                  )}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
