function Icon({ slug }: { slug: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (slug === "systems") {
    return (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <rect x="8" y="3" width="8" height="4" rx="1" {...common} />
        <rect x="3" y="17" width="6" height="4" rx="1" {...common} />
        <rect x="15" y="17" width="6" height="4" rx="1" {...common} />
        <path d="M12 7v4M6 17v-3h12v3M12 11v3" {...common} />
      </svg>
    );
  }
  if (slug === "automation") {
    return (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path d="M12 8a4 4 0 100 8 4 4 0 000-8z" {...common} />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" {...common} />
      </svg>
    );
  }
  if (slug === "revops") {
    return (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path d="M4 5h16l-6 7v6l-4 2v-8L4 5z" {...common} />
      </svg>
    );
  }
  if (slug === "product-ops") {
    return (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <rect x="3" y="4" width="18" height="14" rx="2" {...common} />
        <path d="M3 9h18M8 13h3M8 16h5" {...common} />
      </svg>
    );
  }
  if (slug === "chief-of-staff") {
    return (
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <circle cx="12" cy="12" r="8" {...common} />
        <path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4L12 8z" {...common} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      <path d="M8 7h8M8 12h8M8 17h5" {...common} />
      <rect x="4" y="4" width="16" height="16" rx="2" {...common} />
    </svg>
  );
}

const ACCENT: Record<string, string> = {
  operations: "bg-sky-50 text-sky-700",
  systems: "bg-emerald-50 text-emerald-700",
  automation: "bg-amber-50 text-amber-700",
  revops: "bg-violet-50 text-violet-700",
  "product-ops": "bg-indigo-50 text-indigo-700",
  "chief-of-staff": "bg-teal-50 text-teal-700",
};

export default function CategoryMark({ slug }: { slug: string }) {
  return (
    <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${ACCENT[slug] || "bg-slate-50 text-slate-700"}`}>
      <Icon slug={slug} />
    </div>
  );
}
