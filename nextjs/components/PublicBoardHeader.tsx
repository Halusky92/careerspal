type HeaderValue = number | null | undefined;

function figure(value: HeaderValue) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.floor(value).toLocaleString("en-US");
}

export default function PublicBoardHeader({
  active = null,
  newThisWeek = null,
  companies = null,
  variant = "bar",
  className = "",
}: {
  active?: HeaderValue;
  newThisWeek?: HeaderValue;
  companies?: HeaderValue;
  variant?: "bar" | "inline";
  className?: string;
}) {
  const items = [
    { label: "Active Jobs", value: figure(active) },
    { label: "New This Week", value: figure(newThisWeek) },
    { label: "Companies Hiring", value: figure(companies) },
  ].filter((item): item is { label: string; value: string } => item.value != null);
  if (items.length === 0) return null;
  const cols = items.length >= 3 ? "grid-cols-3" : items.length === 2 ? "grid-cols-2" : "grid-cols-1";
  const inline = variant === "inline";
  const grid = (
    <dl
      aria-label="Live board"
      className={[
        "grid gap-x-3",
        cols,
        inline ? "sm:flex sm:w-fit sm:max-w-full sm:justify-start sm:gap-x-8" : "",
        inline ? className : "",
      ].join(" ")}
    >
      {items.map((item) => (
        <div key={item.label} className={["min-w-0 px-0.5 text-center", inline ? "sm:shrink-0 sm:px-0 sm:text-left" : ""].join(" ")}>
          <dd className="text-lg font-semibold tabular-nums leading-none text-teal-300 sm:text-xl">{item.value}</dd>
          <dt className="mt-1 text-[11px] font-medium leading-4 text-indigo-100/80 sm:text-sm">{item.label}</dt>
        </div>
      ))}
    </dl>
  );
  if (variant === "inline") return grid;
  return (
    <section className={`overflow-x-clip border-b border-white/10 bg-[#2A2344] text-white ${className}`}>
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 sm:py-3.5">{grid}</div>
    </section>
  );
}
