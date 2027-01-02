"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Old alert overlays now return to the existing catalog. Direct job URLs stay unchanged. */
export default function AlertNewRoles({ kind }: { kind: "jobs" | "companies" }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const active = params.get("alert") === "new";

  useEffect(() => {
    if (!active) return;
    const next = new URLSearchParams(params.toString());
    next.delete("alert");
    const qs = next.toString();
    const fallback = kind === "companies" ? "/companies" : "/jobs";
    router.replace(qs ? `${pathname}?${qs}` : pathname || fallback);
  }, [active, kind, params, pathname, router]);

  return null;
}
