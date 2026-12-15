"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Compass from "./Compass";
import HeroAtlas from "./HeroAtlas";
import PublicBoardHeader from "./PublicBoardHeader";
import { useHomeBoardMotion } from "./HomeBoardMotion";
import { useSupabaseAuth } from "./Providers";
import { heroCompanyLine, type HeroFace } from "../lib/heroProof";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

let lockedHeroFaces: HeroFace[] | null = null;

function HeroFaces({ faces }: { faces: HeroFace[] }) {
  if (lockedHeroFaces === null && faces.length > 0) lockedHeroFaces = faces;
  const [broken, setBroken] = useState<string[]>([]);
  const source = lockedHeroFaces ?? faces;
  const shown = source.filter((face) => !broken.includes(face.slug));
  if (shown.length === 0) return null;
  const drop = (slug: string) => {
    if (lockedHeroFaces) lockedHeroFaces = lockedHeroFaces.filter((face) => face.slug !== slug);
    setBroken((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
  };

  return (
    <ul className="flex items-center" aria-label="Companies hiring on the board">
      {shown.map((face, index) => (
        <li
          key={face.slug}
          className="cp-hero-face is-in relative h-8 w-8 overflow-hidden rounded-full border-2 border-[#fffdf8] bg-[#fffdf8] shadow-[0_4px_12px_rgba(8,6,18,0.35)]"
          style={{ zIndex: shown.length - index, marginLeft: index === 0 ? 0 : -8, animationDelay: `${index * 90}ms` }}
        >
          <Link href={`/companies/${face.slug}`} aria-label={face.name} className="block h-full w-full">
            <img src={face.logo} alt="" className="h-full w-full object-contain" onError={() => drop(face.slug)} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" />
      <path d="M5 8.2 7.1 10.2 11 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M8 1.8 13 3.6v4.1c0 3-2.1 4.9-5 6.3-2.9-1.4-5-3.3-5-6.3V3.6L8 1.8Z" strokeLinejoin="round" />
      <path d="M6 8.1 7.4 9.5 10.2 6.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const Hero: React.FC<{ header?: BoardHeader; faces?: HeroFace[] }> = ({ header = null, faces = [] }) => {
  const { profile } = useSupabaseAuth();
  const board = useHomeBoardMotion();
  const loading = board?.motion.loading ?? false;
  const personalized = board?.motion.personalized ?? false;
  const companyLine = heroCompanyLine(header?.companies ?? 0);

  const firstName = useMemo(() => {
    const name = (profile?.name || "").trim();
    if (!name) return null;
    const token = name.split(/\s+/)[0];
    if (!token || token.includes("@")) return null;
    return token;
  }, [profile?.name]);

  return (
    <section className="relative overflow-hidden text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="cp-hero-map absolute inset-y-0 right-0 w-full opacity-80 sm:w-[68%]">
          <HeroAtlas />
        </div>
      </div>
      <div className="pointer-events-none relative mx-auto max-w-6xl px-4 pb-10 pt-16 sm:px-6 sm:pb-12 sm:pt-14">
        <div className="pointer-events-auto max-w-xl" data-hero-copy>
          {firstName ? (
            <p className="flex items-center gap-2 text-sm font-medium text-teal-100">
              <Compass className="h-4 w-4 text-[#6ee7b7]" spinning={loading} oriented={!loading} />
              Hello, {firstName}
            </p>
          ) : null}
          <h1 className="text-[2rem] font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl">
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
          <div className="mt-7">
            <a
              href="/onboard"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-teal-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-teal-700"
            >
              <Compass className="h-4 w-4" spinning={loading} oriented={personalized && !loading} />
              Find my next role
            </a>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <HeroFaces faces={faces} />
              {companyLine ? <p className="text-sm font-medium text-white/90">{companyLine}</p> : null}
            </div>
            <ul className="mt-4 flex flex-wrap gap-2">
              <li className="inline-flex h-9 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 text-sm font-medium text-white">
                <span className="text-[#6ee7b7]"><CheckIcon /></span>
                Verified jobs only
              </li>
              <li className="inline-flex h-9 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 text-sm font-medium text-white">
                <span className="text-[#6ee7b7]"><ShieldIcon /></span>
                No scams, no junk
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
