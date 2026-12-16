"use client";

import { useRouter } from "next/navigation";
import Pricing from "../../components/Pricing";
import { useSupabaseAuth } from "../../components/Providers";
import { postingOwnerKey, writePostingItem } from "../../lib/postingSession";
import { PlanType } from "../../types";

export default function PricingClient({ companies }: { companies: number }) {
  const router = useRouter();
  const { user, profile } = useSupabaseAuth();

  const handleSelectPlan = (type: PlanType, price: number) => {
    writePostingItem("cp_selected_plan", postingOwnerKey(user?.id, profile?.email), JSON.stringify({ type, price }));
    router.push("/post-a-job");
  };

  return (
    <div className="bg-[#282241] pt-6 text-white">
      <Pricing companies={companies} onSelectPlan={handleSelectPlan} />
    </div>
  );
}
