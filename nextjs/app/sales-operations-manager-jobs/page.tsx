import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "sales-operations-manager";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function SalesOperationsManagerJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
