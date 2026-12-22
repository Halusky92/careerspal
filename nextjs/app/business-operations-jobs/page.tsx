import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "business-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function BusinessOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
