import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "gtm-systems";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function GtmSystemsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
