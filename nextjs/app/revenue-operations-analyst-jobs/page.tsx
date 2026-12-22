import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "revenue-operations-analyst";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function RevenueOperationsAnalystJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
