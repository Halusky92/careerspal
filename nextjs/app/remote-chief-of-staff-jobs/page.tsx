import type { Metadata } from "next";
import RemoteRoleScreen, { remoteRoleMetadata } from "../../components/RemoteRoleScreen";

const PATH = "/remote-chief-of-staff-jobs";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return remoteRoleMetadata(PATH);
}

export default function RemoteChiefOfStaffJobsPage() {
  return <RemoteRoleScreen path={PATH} />;
}
