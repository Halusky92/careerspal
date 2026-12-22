import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "automation-engineer";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function AutomationEngineerJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
