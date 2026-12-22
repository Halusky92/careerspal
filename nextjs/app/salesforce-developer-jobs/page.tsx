import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "salesforce-developer";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function SalesforceDeveloperJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
