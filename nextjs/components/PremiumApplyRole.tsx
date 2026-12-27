import Link from "next/link";
import type { PremiumApplyRole } from "../lib/premiumApplyJob";

export default function PremiumApplyRoleCard({ role }: { role: PremiumApplyRole }) {
  return (
    <aside className="cp-premium-fact mx-auto mb-8 max-w-3xl rounded-lg px-5 py-4 text-left" aria-label="Role you were applying to">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6ee7b7]">This role</p>
      <p className="mt-2 text-lg font-semibold tracking-tight text-white">
        <Link href={role.href} className="hover:underline">
          {role.title}
        </Link>
      </p>
      {role.company ? <p className="mt-1 text-sm text-white/80">{role.company}</p> : null}
      <p className="mt-1 text-sm font-medium text-white">
        {role.pay || "This information is not provided by the employer."}
      </p>
    </aside>
  );
}
