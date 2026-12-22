import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "deal-desk";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function DealDeskJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
