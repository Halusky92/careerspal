"use client";

import Hero from "./Hero";
import type { HeroFace } from "../lib/heroProof";

type BoardHeader = {
  active: number;
  newThisWeek: number;
  companies: number;
} | null;

export default function HomeHero({
  header = null,
  faces = [],
}: {
  header?: BoardHeader;
  faces?: HeroFace[];
}) {
  return <Hero header={header} faces={faces} />;
}
