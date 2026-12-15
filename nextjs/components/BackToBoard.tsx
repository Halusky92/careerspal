"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { JOBS_RETURN_KEY, jobsBoardHref, readJobsReturnPlace } from "../lib/jobsReturn";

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
  const fallback = `/jobs?jobId=${encodeURIComponent(jobId)}`;
  const [href, setHref] = useState(fallback);
  useEffect(() => {
    try {
      const place = readJobsReturnPlace(window.sessionStorage.getItem(JOBS_RETURN_KEY));
      setHref(jobsBoardHref(jobId, place));
    } catch {
      setHref(fallback);
    }
  }, [fallback, jobId]);
  return (
    <Link
      href={href}
      scroll={false}
      className={className}
      onClick={(event) => {
        let place = null;
        try {
          place = readJobsReturnPlace(window.sessionStorage.getItem(JOBS_RETURN_KEY));
        } catch {
          place = null;
        }
        const next = jobsBoardHref(jobId, place);
        event.preventDefault();
        router.push(next);
      }}
    >
      {children}
    </Link>
  );
}
