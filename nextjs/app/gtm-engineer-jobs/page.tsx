import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "gtm-engineer";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function GtmEngineerJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
