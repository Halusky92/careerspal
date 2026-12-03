import type { Metadata } from "next";
import RemoteRoleScreen, { remoteRoleMetadata } from "../../components/RemoteRoleScreen";

const PATH = "/remote-automation-jobs";

export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return remoteRoleMetadata(PATH);
}

export default function RemoteAutomationJobsPage() {
  return <RemoteRoleScreen path={PATH} />;
}
