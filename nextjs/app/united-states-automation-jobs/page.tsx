import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/united-states-automation-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function UnitedStatesAutomationJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
