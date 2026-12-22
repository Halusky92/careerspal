import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "sales-operations-analyst";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function SalesOperationsAnalystJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
