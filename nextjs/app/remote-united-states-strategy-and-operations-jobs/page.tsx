import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-strategy-and-operations-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesStrategyAndOperationsJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
