import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/united-states-gtm-engineer-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function UnitedStatesGtmEngineerJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
