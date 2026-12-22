import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-program-manager-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesProgramManagerJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
