import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "strategy-and-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function StrategyAndOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
