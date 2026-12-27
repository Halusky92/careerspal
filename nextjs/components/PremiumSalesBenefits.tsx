const BENEFITS = [
  {
    title: "Be among the first to know",
    text: "Instant job alerts from the filters you saved.",
  },
  {
    title: "Find roles that fit you",
    text: "Matching public roles from the search you saved.",
  },
  {
    title: "Unlock direct applications",
    text: "Apply on the company site from the listing.",
  },
] as const;

export default function PremiumSalesBenefits({ className = "" }: { className?: string }) {
  return (
    <section className={className} aria-label="Premium benefits">
      <ul className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-3">
        {BENEFITS.map((item) => (
          <li key={item.title} className="cp-premium-fact rounded-lg px-4 py-4 text-left">
            <p className="text-sm font-semibold text-white">{item.title}</p>
            <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
