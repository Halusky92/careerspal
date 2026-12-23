import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "business-systems-analyst";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function BusinessSystemsAnalystJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
