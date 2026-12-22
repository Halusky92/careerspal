import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "revenue-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function RevenueOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
