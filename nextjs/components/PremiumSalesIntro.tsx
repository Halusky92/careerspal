export const PREMIUM_SALES_HEADING = "Find better roles. Apply sooner.";
export const PREMIUM_SALES_SUBHEADING =
  "Get instant alerts and personalized job matches. Spend less time searching.";

export default function PremiumSalesIntro({
  headingAs = "h1",
  titleClassName = "cp-premium-title mx-auto max-w-4xl",
  heading = PREMIUM_SALES_HEADING,
  subheading = PREMIUM_SALES_SUBHEADING,
}: {
  headingAs?: "h1" | "h2";
  titleClassName?: string;
  heading?: string;
  subheading?: string;
}) {
  const Heading = headingAs;
  return (
    <div className="text-center">
      <Heading className={titleClassName}>{heading}</Heading>
      <p className="mx-auto mt-3 max-w-2xl text-base leading-6 text-white/80 sm:text-lg">{subheading}</p>
    </div>
  );
}
