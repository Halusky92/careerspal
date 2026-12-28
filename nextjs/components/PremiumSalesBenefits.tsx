const BENEFITS = [
  {
    title: "Instant job alerts",
    text: "Instant email when a saved search matches.",
  },
  {
    title: "Unlimited company tracking",
    text: "Follow companies without a cap.",
  },
  {
    title: "Instant company alerts",
    text: "Instant email when a followed company adds a role.",
  },
  {
    title: "Direct applications",
    text: "Apply on the company site from the listing.",
  },
] as const;

export default function PremiumSalesBenefits({
  className = "",
  items = BENEFITS,
  gridClassName = "sm:grid-cols-2 lg:grid-cols-4",
}: {
  className?: string;
  items?: readonly { title: string; text: string }[];
  gridClassName?: string;
}) {
  return (
    <section className={className} aria-label="Premium benefits">
      <ul className={`mx-auto grid max-w-4xl gap-3 ${gridClassName}`}>
        {items.map((item) => (
          <li key={item.title} className="cp-premium-fact rounded-lg px-4 py-4 text-left">
            <p className="text-sm font-semibold text-white">{item.title}</p>
            <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
