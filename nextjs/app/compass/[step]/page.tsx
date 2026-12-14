import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CompassScreen from "../../../components/compass/CompassScreen";
import { getCanonicalSiteUrl } from "../../../lib/alerts/siteUrl";
import { COMPASS_FLOW, compassStep, type CompassStepId } from "../../../lib/compass";

type PageProps = { params: Promise<{ step: string }> };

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
  return <CompassScreen step={step.id as CompassStepId} />;
}
