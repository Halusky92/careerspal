"use client";

import Hero from "./Hero";
import type { HiringEmployer } from "../lib/companyBoard";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

export default function HomeHero({
  header = null,
  employers = [],
}: {
  header?: BoardHeader;
  employers?: HiringEmployer[];
}) {
  return <Hero header={header} employers={employers} />;
}
