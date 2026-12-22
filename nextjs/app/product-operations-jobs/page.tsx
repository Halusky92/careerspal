import TitleHubScreen, { titleHubMetadata } from "../../components/TitleHubScreen";

const SLUG = "product-operations";

export const revalidate = 300;

export function generateMetadata() {
  return titleHubMetadata(SLUG);
}

export default function ProductOperationsJobsPage() {
  return <TitleHubScreen slug={SLUG} />;
}
