const FACES = ["/upgrade-faces/woman-glasses.jpg", "/upgrade-faces/woman.jpg", "/upgrade-faces/man.jpg"];

export const PREMIUM_SALES_HEADING = "Find better roles. Apply sooner.";
export const PREMIUM_SALES_SUBHEADING =
  "Get instant alerts and personalized job matches. Spend less time searching.";

function Face({ src }: { src: string }) {
  return <img src={src} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-[#282241]" />;
}

function Stars() {
  return (
    <span className="inline-flex gap-0.5 text-[#22c55e]" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <svg key={index} viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M10 1.8l2.1 4.7 5.1.6-3.8 3.4.9 5-4.3-2.5L5.7 15.5l.9-5L2.8 7.1l5.1-.6L10 1.8z" />
        </svg>
      ))}
    </span>
  );
}

export default function PremiumSalesIntro({
  headingAs = "h1",
  titleClassName = "cp-premium-title mx-auto max-w-4xl",
}: {
  headingAs?: "h1" | "h2";
  titleClassName?: string;
}) {
  const Heading = headingAs;
  return (
    <div className="text-center">
      <Heading className={titleClassName}>{PREMIUM_SALES_HEADING}</Heading>
      <p className="mx-auto mt-4 max-w-2xl text-base leading-6 text-white/80 sm:text-lg">{PREMIUM_SALES_SUBHEADING}</p>
      <div className="mt-6 flex flex-col items-center gap-2">
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {FACES.map((src) => (
              <Face key={src} src={src} />
            ))}
          </div>
          <Stars />
        </div>
      </div>
    </div>
  );
}
