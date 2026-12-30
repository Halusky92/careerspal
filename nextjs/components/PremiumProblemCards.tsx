const PROBLEMS = [
  { problem: "Remote shouldn't mean guessing.", solution: "Clear location eligibility." },
  { problem: "Salary shouldn't be a mystery.", solution: "Employer-published salaries." },
  { problem: "Ops titles are confusing.", solution: "Focused Operations categories." },
  { problem: "Dead listings waste time.", solution: "Regular listing freshness checks." },
  { problem: "New roles are easy to miss.", solution: "Personalized job alerts." },
  { problem: "Too many irrelevant results.", solution: "Career Compass matching." },
] as const;

export default function PremiumProblemCards({ className = "" }: { className?: string }) {
  return (
    <section className={className} aria-label="Built around the problems job seekers face">
      <h2 className="text-center text-xl font-semibold tracking-tight text-white sm:text-2xl">
        Built around the problems job seekers face
      </h2>
      <ul className="mx-auto mt-4 grid max-w-[560px] gap-3">
        {PROBLEMS.map((item) => (
          <li key={item.problem} className="rounded-xl border border-[#46415f] bg-gradient-to-br from-[#322e4d] to-[#25223f] px-4 py-3.5 text-left">
            <p className="text-sm font-semibold text-white">{item.problem}</p>
            <p className="mt-1 text-sm leading-5 text-[#D6CDEA]">{item.solution}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
