import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "chief-of-staff";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function ChiefOfStaffJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
