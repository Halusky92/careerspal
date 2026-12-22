import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/remote-united-states-revops-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function RemoteUnitedStatesRevopsJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
