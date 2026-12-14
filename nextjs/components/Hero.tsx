"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import Compass from "./Compass";
import HeroAtlas from "./HeroAtlas";
import PublicBoardHeader from "./PublicBoardHeader";
import { useHomeBoardMotion } from "./HomeBoardMotion";
import { useSupabaseAuth } from "./Providers";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

const Hero: React.FC<{ header?: BoardHeader }> = ({ header = null }) => {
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

  const findNextRole = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const block = document.getElementById("career-compass-start");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!block || reduce) return;
    event.preventDefault();
    const rect = block.getBoundingClientRect();
    const inView = rect.top < window.innerHeight * 0.85 && rect.bottom > 80;
    const go = () => window.setTimeout(() => window.location.assign("/compass"), 720);
    if (inView) {
      block.classList.add("is-lit");
      go();
      return;
    }
    block.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      block.classList.add("is-lit");
      go();
    }, 420);
  };

  return (
    <section className="relative overflow-hidden bg-[#2A2344] text-white">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="cp-hero-map absolute inset-y-0 right-0 w-full sm:w-[70%]">
          <HeroAtlas />
        </div>
        <Compass
          className="absolute right-4 top-4 h-12 w-12 text-[#6ee7b7] sm:right-[9%] sm:top-[22%] sm:h-[4.5rem] sm:w-[4.5rem]"
          spinning={loading}
          oriented={personalized && !loading}
        />
      </div>
      <div className="relative mx-auto flex min-h-[220px] max-w-6xl flex-col justify-end px-4 pb-8 pt-20 sm:min-h-[248px] sm:px-6 sm:pb-9 sm:pt-10">
        {firstName ? (
          <p className="flex items-center gap-2 text-sm font-medium text-teal-100 transition-opacity duration-300">
            <Compass className="h-4 w-4 text-[#6ee7b7]" spinning={loading} oriented={!loading} />
            Hello, {firstName}
          </p>
        ) : null}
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
          <a
            href="/compass"
            onClick={findNextRole}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-teal-600 px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
          >
            <Compass className="h-4 w-4" />
            Find my next role
          </a>
          <Link
            href="/compass"
            className="inline-flex h-10 items-center rounded-md border border-white/30 px-4 text-sm font-semibold text-white transition-colors duration-200 hover:bg-white/10"
          >
            Browse all jobs
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Hero;
