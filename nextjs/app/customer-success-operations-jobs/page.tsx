import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "customer-success-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function CustomerSuccessOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
