import type { ReactNode } from "react";

function Mark({ name }: { name: "board" | "link" | "eye" | "clock" | "mail" | "filter" }) {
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
      {name === "eye" ? (
        <>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" {...common} />
          <circle cx="12" cy="12" r="2.5" {...common} />
        </>
      ) : null}
      {name === "clock" ? (
        <>
          <circle cx="12" cy="12" r="8" {...common} />
          <path d="M12 8v5l3 2" {...common} />
        </>
      ) : null}
      {name === "mail" ? (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <path d="M4 7l8 6 8-6" {...common} />
        </>
      ) : null}
      {name === "filter" ? <path d="M4 5h16l-6 7v6l-4 2v-8L4 5z" {...common} /> : null}
    </svg>
  );
}

export type OfferIcon = "board" | "link" | "eye" | "clock" | "mail" | "filter";

export default function OfferLayout({
  title,
  lede,
  note,
  cards,
  action,
  gridTitle,
  items,
  faqs,
}: {
  title: string;
  lede: string;
  note?: string;
  cards: ReactNode;
  action: ReactNode;
  gridTitle: string;
  items: { icon: OfferIcon; title: string; text: string }[];
  faqs: { q: string; a: string }[];
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-20 pt-8">
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/80">{lede}</p>
        {note ? <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-white/70">{note}</p> : null}
      </div>
      <div className="mt-8">{cards}</div>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
      <section className="mt-16" aria-label={gridTitle}>
        <h2 className="text-center text-2xl font-semibold tracking-tight text-white">{gridTitle}</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li key={item.title} className="cp-premium-fact rounded-lg px-5 py-5 text-left">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#0D9488] bg-[#0F766E]/20 text-[#6ee7b7]">
                <Mark name={item.icon} />
              </div>
              <p className="text-sm font-semibold text-white">{item.title}</p>
              <p className="mt-1 text-sm leading-5 text-white/75">{item.text}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="mx-auto mt-16 max-w-2xl" aria-label="FAQ">
        <h2 className="text-center text-2xl font-semibold tracking-tight text-white">FAQ</h2>
        <div className="mt-6 divide-y divide-white/15 border-y border-white/15">
          {faqs.map((item) => (
            <details key={item.q} className="group py-3">
              <summary className="cursor-pointer text-sm font-semibold text-white">{item.q}</summary>
              <p className="mt-2 text-sm leading-6 text-white/75">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
