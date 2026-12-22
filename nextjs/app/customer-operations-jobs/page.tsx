import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "customer-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function CustomerOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
