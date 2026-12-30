/**
 * Collected CareersPal job-search themes, written as short chat lines.
 * These are discussion themes, not customer reviews. No names, stars, or quotes.
 */
const THEMES = [
  { theme: "Remote shouldn't mean guessing.", reply: "Clear location eligibility." },
  { theme: "Salary shouldn't be a mystery.", reply: "Employer-published salaries." },
  { theme: "Ops titles are confusing.", reply: "Focused Operations categories." },
  { theme: "Dead listings waste time.", reply: "Regular listing freshness checks." },
  { theme: "New roles are easy to miss.", reply: "Personalized job alerts." },
  { theme: "Too many irrelevant results.", reply: "Career Compass matching." },
] as const;

export default function PremiumDiscussionBubbles({ className = "" }: { className?: string }) {
  return (
    <section className={className} aria-label="Job-search themes CareersPal already collected">
      <h2 className="text-center text-xl font-semibold tracking-tight text-white sm:text-2xl">
        Built around the problems job seekers face
      </h2>
      <p className="mx-auto mt-2 max-w-[560px] text-center text-sm leading-6 text-[#D6CDEA]">
        These are collected search themes, not customer reviews.
      </p>
      <ul className="mx-auto mt-4 grid max-w-[560px] gap-3">
        {THEMES.map((item) => (
          <li key={item.theme} className="grid gap-1.5">
            <p className="max-w-[88%] justify-self-start rounded-2xl rounded-bl-md border border-white/10 bg-white/10 px-3.5 py-2.5 text-left text-sm leading-5 text-white">
              {item.theme}
            </p>
            <p className="max-w-[88%] justify-self-end rounded-2xl rounded-br-md border border-[#0D9488]/40 bg-[#0D9488]/20 px-3.5 py-2.5 text-left text-sm leading-5 text-[#D6CDEA]">
              {item.reply}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
