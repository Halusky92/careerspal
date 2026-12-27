const BENEFITS = [
  {
    title: "Instant alerts",
    text: "Instant matches from saved filters go out until the membership ends.",
  },
  {
    title: "Personalized job matches",
    text: "Compass keeps the search you saved and shows the matching public roles.",
  },
  {
    title: "Apply sooner",
    text: "Apply is on the company site. With an upgrade, Apply opens.",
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
