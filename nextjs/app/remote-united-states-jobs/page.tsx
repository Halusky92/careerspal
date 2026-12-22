import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
