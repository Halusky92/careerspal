import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "business-systems";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function BusinessSystemsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
