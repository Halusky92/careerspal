import type { Metadata } from "next";
import CompassScreen from "../../components/compass/CompassScreen";
import { getCanonicalSiteUrl } from "../../lib/alerts/siteUrl";
import { compassStep } from "../../lib/compass";

const step = compassStep("open");

export const metadata: Metadata = {
  title: "Find your next role — CareersPal",
  description: step?.description || "A short search for your next Operations role on CareersPal.",
  alternates: { canonical: `${getCanonicalSiteUrl()}/onboard` },
};

export default function CompassOpenPage() {
  return <CompassScreen step="open" />;
}
