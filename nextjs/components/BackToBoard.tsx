"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JOBS_RETURN_KEY, readJobsReturnPlace } from "../lib/jobsReturn";

export default function BackToBoard({
  jobId,
  className,
  children,
}: {
  jobId: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const href = `/jobs?jobId=${encodeURIComponent(jobId)}`;
  return (
    <Link
      href={href}
      scroll={false}
      className={className}
      onClick={(event) => {
        const phone = window.matchMedia("(max-width: 1023px)").matches;
        if (phone) {
          event.preventDefault();
          try {
            window.sessionStorage.removeItem(JOBS_RETURN_KEY);
          } catch {
            // the list link still drops the open role
          }
          router.push("/jobs");
          return;
        }
        try {
          const place = readJobsReturnPlace(window.sessionStorage.getItem(JOBS_RETURN_KEY));
          if (!place || window.history.length < 2) return;
          event.preventDefault();
          window.history.back();
        } catch {
          // the link still returns to the board
        }
      }}
    >
      {children}
    </Link>
  );
}
