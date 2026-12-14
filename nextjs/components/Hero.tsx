"use client";

import React, { useMemo } from "react";
import Compass from "./Compass";
import HeroAtlas from "./HeroAtlas";
import PublicBoardHeader from "./PublicBoardHeader";
import { LogoStack } from "./HomeSales";
import { useHomeBoardMotion } from "./HomeBoardMotion";
import { useSupabaseAuth } from "./Providers";
import type { HiringEmployer } from "../lib/companyBoard";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

const Hero: React.FC<{ header?: BoardHeader; employers?: HiringEmployer[] }> = ({ header = null, employers = [] }) => {
  const { profile } = useSupabaseAuth();
  const board = useHomeBoardMotion();
  const loading = board?.motion.loading ?? false;
  const personalized = board?.motion.personalized ?? false;

  const firstName = useMemo(() => {
    const name = (profile?.name || "").trim();
    if (!name) return null;
    const token = name.split(/\s+/)[0];
    if (!token || token.includes("@")) return null;
    return token;
  }, [profile?.name]);

  return (
    <section className="relative overflow-hidden text-white">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="cp-hero-map absolute inset-y-0 right-0 w-full opacity-80 sm:w-[68%]">
          <HeroAtlas />
        </div>
      </div>
      <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-8 pt-16 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-6 sm:pb-10 sm:pt-12">
        <div>
          {firstName ? (
            <p className="flex items-center gap-2 text-sm font-medium text-teal-100">
              <Compass className="h-4 w-4 text-[#6ee7b7]" spinning={loading} oriented={!loading} />
              Hello, {firstName}
            </p>
          ) : null}
          <h1 className="max-w-xl text-[2rem] font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl">
            Find your next Ops role
          </h1>
          <p className="mt-3 max-w-md text-base text-white/80">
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
          <div className="mt-7 flex flex-wrap gap-2">
            <a
              href="/compass"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
            >
              <Compass className="h-4 w-4" spinning={loading} oriented={personalized && !loading} />
              Find my next role
            </a>
          </div>
        </div>
        <LogoStack employers={employers} />
      </div>
    </section>
  );
};

export default Hero;
