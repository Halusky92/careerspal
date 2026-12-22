import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "sales-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function SalesOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
