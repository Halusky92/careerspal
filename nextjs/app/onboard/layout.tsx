import type { Metadata } from "next";
import { OnboardFrame } from "../../components/compass/CompassScreen";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function OnboardLayout({ children }: { children: React.ReactNode }) {
  return <OnboardFrame>{children}</OnboardFrame>;
}
