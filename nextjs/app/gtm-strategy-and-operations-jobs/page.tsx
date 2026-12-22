import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "gtm-strategy-and-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function GtmStrategyAndOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
