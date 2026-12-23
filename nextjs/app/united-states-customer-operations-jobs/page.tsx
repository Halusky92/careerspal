import UnitedStatesMarketScreen, { unitedStatesMarketMetadata } from "../../components/UnitedStatesMarketScreen";

const PATH = "/united-states-customer-operations-jobs";

export const revalidate = 300;

export function generateMetadata() {
  return unitedStatesMarketMetadata(PATH);
}

export default function UnitedStatesCustomerOperationsJobsPage() {
  return <UnitedStatesMarketScreen path={PATH} />;
}
