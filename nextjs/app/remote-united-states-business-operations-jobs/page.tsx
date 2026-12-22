import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-business-operations-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesBusinessOperationsJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
