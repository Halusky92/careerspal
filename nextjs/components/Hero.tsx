"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import HeroAtlas from "./HeroAtlas";
import PublicBoardHeader from "./PublicBoardHeader";
import { useSupabaseAuth } from "./Providers";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

const Hero: React.FC<{ header?: BoardHeader }> = ({ header = null }) => {
  const { profile } = useSupabaseAuth();

  const firstName = useMemo(() => {
    const name = (profile?.name || "").trim();
    if (!name) return null;
    const token = name.split(/\s+/)[0];
    if (!token || token.includes("@")) return null;
    return token;
  }, [profile?.name]);

  return (
    <section className="relative overflow-hidden bg-[#2A2344] text-white">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="cp-hero-map absolute inset-y-0 right-0 w-full sm:w-[70%]">
          <HeroAtlas />
        </div>
      </div>
      <div className="relative mx-auto flex min-h-[220px] max-w-6xl flex-col justify-end px-4 pb-8 pt-8 sm:min-h-[248px] sm:px-6 sm:pb-9 sm:pt-10">
        {firstName ? <p className="text-sm font-medium text-teal-100">Hello, {firstName}</p> : null}
        <h1 className="max-w-2xl text-[1.75rem] font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">
          Find your next Ops role
        </h1>
        <p className="mt-2 max-w-xl text-sm text-white/80 sm:text-base">
          Salary-first listings with clear scope. Apply on the company site.
        </p>
        {header ? (
          <PublicBoardHeader
            variant="inline"
            className="mt-5"
            active={header.active}
            newThisWeek={header.newThisWeek}
            companies={header.companies}
          />
        ) : null}
        <div className={`${header ? "mt-5 sm:mt-6" : "mt-8 sm:mt-9"} flex flex-wrap gap-2`}>
          <Link
            href="/jobs"
            className="inline-flex h-10 items-center rounded-md bg-white px-4 text-sm font-semibold text-[#2A2344] hover:bg-slate-100"
          >
            Find a job
          </Link>
          <Link
            href="/pricing"
            className="inline-flex h-10 items-center rounded-md bg-teal-600 px-4 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Post a job
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Hero;
