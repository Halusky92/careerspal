import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/united-states-automation-engineer-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function UnitedStatesAutomationEngineerJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
