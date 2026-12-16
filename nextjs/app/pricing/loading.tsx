"use client";

import Pricing from "../../components/Pricing";

export default function PricingLoading() {
  return (
    <div className="bg-[#282241] pt-6 text-white">
      <Pricing onSelectPlan={() => {}} />
    </div>
  );
}
