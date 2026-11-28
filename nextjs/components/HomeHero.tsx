"use client";

import { useRouter } from "next/navigation";
import Hero from "./Hero";

export default function HomeHero() {
  const router = useRouter();
  return <Hero onBrowse={() => router.push("/jobs")} onGetAlerts={() => router.push("/alerts")} />;
}
