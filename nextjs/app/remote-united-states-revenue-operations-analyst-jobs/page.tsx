import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-revenue-operations-analyst-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesRevenueOperationsAnalystJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
