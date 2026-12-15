import { BOARD_PREMIUM_PRICE, formatPremiumUsd } from "../lib/boardAccess";

type FactIcon = "board" | "link" | "mail";

function Mark({ name }: { name: FactIcon }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      {name === "board" ? (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2" {...common} />
          <path d="M8 9h8M8 13h5" {...common} />
        </>
      ) : null}
      {name === "link" ? <path d="M10 13a5 5 0 007.1.1l1.4-1.5a5 5 0 00-7.1-7.1L10 6M14 11a5 5 0 00-7.1-.1L5.5 12.4a5 5 0 007.1 7.1L14 18" {...common} /> : null}
      {name === "mail" ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <path d="M4 7l8 6 8-6" {...common} />
        </>
      ) : null}
    </svg>
  );
}

export default function PremiumFacts({ className = "" }: { className?: string }) {
  const monthly = formatPremiumUsd(BOARD_PREMIUM_PRICE);
  const facts: { icon: FactIcon; title: string; text: string; lead?: boolean }[] = [
    {
      icon: "mail",
      lead: true,
      title: "Instant email alerts",
      text: "Instant alerts are Premium. They come from saved filters and stop when the membership ends.",
    },
    { icon: "mail", title: "One Tuesday email", text: "A free account still gets one email on Tuesday." },
    { icon: "board", title: "The board stays open", text: "Every live role stays on the board." },
    {
      icon: "link",
      title: "Apply is open",
      text: `With Premium, Apply is open for you. Apply is ${monthly}, then you continue on the company site. The board stays open to everyone.`,
    },
  ];

  return (
    <section className={className} aria-label="What Premium is">
      <h2 className="text-center text-2xl font-semibold tracking-tight text-white">What Premium is</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {facts.map((item) => (
          <li key={item.title} className={`rounded-lg px-5 py-5 text-left ${item.lead ? "cp-premium-fact cp-premium-fact-lead" : "cp-premium-fact"}`}>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#0D9488] bg-[#0F766E]/20 text-[#6ee7b7]">
              <Mark name={item.icon} />
            </div>
            <p className="text-sm font-semibold text-white">{item.title}</p>
            <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
