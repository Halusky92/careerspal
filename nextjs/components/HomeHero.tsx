"use client";

import Hero from "./Hero";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

export default function HomeHero({ header = null }: { header?: BoardHeader }) {
  return <Hero header={header} />;
}
