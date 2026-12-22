import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "gtm";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function GtmJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
