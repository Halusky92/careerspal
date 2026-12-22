import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "marketing-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function MarketingOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
