import PricingClient from "./PricingClient";
import { loadHomeBoardSnapshot } from "../../lib/publicBoardCatalog";

export const revalidate = 60;

export default async function PricingPage() {
  const board = await loadHomeBoardSnapshot("guest").catch(() => null);
  return <PricingClient companies={board?.header?.companies ?? 0} />;
}
