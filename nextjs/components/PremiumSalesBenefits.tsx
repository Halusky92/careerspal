type BenefitIcon = "bell" | "apply" | "companies" | "search";

const BENEFITS = [
  {
    icon: "bell" as const,
    title: "Instant alerts",
    text: "Never miss a relevant opening.",
  },
  {
    icon: "apply" as const,
    title: "Direct applications",
    text: "Apply directly on company career pages.",
  },
  {
    icon: "companies" as const,
    title: "Unlimited company tracking",
    text: "Follow companies without a cap.",
  },
  {
    icon: "search" as const,
    title: "Saved searches",
    text: "Keep a second saved search.",
  },
] as const;

function BenefitMark({ name }: { name: BenefitIcon }) {
  const common = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 text-[#C4B5FD]" aria-hidden="true">
      {name === "bell" ? (
        <>
          <path d="M6 9a6 6 0 1112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 13 6 9z" {...common} />
          <path d="M10 18.5a2 2 0 004 0" {...common} />
        </>
      ) : null}
      {name === "apply" ? (
        <>
          <path d="M14 5h5v5" {...common} />
          <path d="M10 14L19 5" {...common} />
          <path d="M19 13.5V18a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h4.5" {...common} />
        </>
      ) : null}
      {name === "companies" ? (
        <>
          <path d="M4 20V8l8-4 8 4v12" {...common} />
          <path d="M9 20v-6h6v6" {...common} />
        </>
      ) : null}
      {name === "search" ? (
        <>
          <circle cx="11" cy="11" r="6" {...common} />
          <path d="M16 16l4 4" {...common} />
        </>
      ) : null}
    </svg>
  );
}

export default function PremiumSalesBenefits({
  className = "",
  items = BENEFITS,
  gridClassName = "sm:grid-cols-2 lg:grid-cols-4",
}: {
  className?: string;
  items?: readonly { icon?: BenefitIcon; title: string; text: string }[];
  gridClassName?: string;
}) {
  return (
    <section className={className} aria-label="Premium benefits">
      <ul className={`mx-auto grid max-w-4xl gap-3 ${gridClassName}`}>
        {items.map((item) => (
          <li key={item.title} className="cp-upgrade-benefit rounded-xl px-4 py-4 text-left">
            {item.icon ? (
              <div className="mb-3">
                <BenefitMark name={item.icon} />
              </div>
            ) : null}
            <p className="text-sm font-semibold text-white">{item.title}</p>
            <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
