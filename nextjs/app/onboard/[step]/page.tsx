import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import CompassScreen from "../../../components/compass/CompassScreen";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { publicMatchBoard } from "../../../lib/boardFilterIndex";
import { COMPASS_FLOW, compassStep, type CompassStepId } from "../../../lib/compass";
import { loadCachedBoardCatalog } from "../../../lib/publicBoardCatalog";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { premiumSalesPreviewEnabled } from "../../../lib/premiumCatalog";
import type { Job } from "../../../types";

type PageProps = { params: Promise<{ step: string }> };

export const revalidate = 300;

async function MatchesScreen() {
  let initialBoard: Job[] | null = null;
  if (supabaseAdmin) {
    try {
      initialBoard = publicMatchBoard(await loadCachedBoardCatalog());
    } catch {
      initialBoard = null;
    }
  }
  if (!initialBoard) return <CompassScreen step="matches" />;
  return <CompassScreen step="matches" initialBoard={initialBoard} />;
}

export function generateStaticParams() {
  return COMPASS_FLOW.filter((step) => step.id !== "open").map((step) => ({ step: step.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { step: id } = await params;
  const step = compassStep(id);
  if (!step || step.id === "open") return {};
  const canonical = `${getCanonicalSiteUrl()}${step.path}`;
  const title = `${step.title} — CareersPal`;
  return {
    title,
    description: step.description,
    alternates: { canonical },
    openGraph: { title, description: step.description, url: canonical, type: "website" },
  };
}

export default async function CompassStepPage({ params }: PageProps) {
  const { step: id } = await params;
  const step = compassStep(id);
  if (!step || step.id === "open") notFound();
  if (step.id !== "matches") {
    return (
      <CompassScreen
        step={step.id as CompassStepId}
        salesPreview={step.id === "premium"}
        previewCatalog={step.id === "premium" && premiumSalesPreviewEnabled()}
      />
    );
  }
  return (
    <Suspense fallback={<CompassScreen step="matches" initialBoard={null} />}>
      <MatchesScreen />
    </Suspense>
  );
}
