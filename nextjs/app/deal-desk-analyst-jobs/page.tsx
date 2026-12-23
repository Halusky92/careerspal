import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "deal-desk-analyst";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function DealDeskAnalystJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
