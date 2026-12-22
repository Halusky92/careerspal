import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "program-manager";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function ProgramManagerJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
