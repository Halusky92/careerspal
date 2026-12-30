/**
 * Future real reviews. Stars and names stay hidden until a rating is stored.
 * Do not invent customers, quotes, or counts here.
 */
export type PremiumReview = {
  id: string;
  rating: number;
  quote: string;
  name: string;
};

export default function PremiumReviews({ reviews = [] }: { reviews?: PremiumReview[] }) {
  const real = reviews.filter(
    (review) =>
      review.id &&
      review.quote.trim() &&
      review.name.trim() &&
      Number.isFinite(review.rating) &&
      review.rating > 0,
  );
  if (real.length === 0) return null;
  return (
    <section className="mx-auto mt-10 max-w-[560px]" aria-label="Member reviews">
      <ul className="grid gap-3">
        {real.map((review) => (
          <li key={review.id} className="rounded-xl border border-white/15 bg-white/5 px-4 py-4 text-left">
            <p className="text-sm leading-6 text-white/85">{review.quote}</p>
            <p className="mt-2 text-sm font-semibold text-white">{review.name}</p>
            <p className="mt-1 text-xs text-[#F6C445]" aria-label={`${review.rating} out of 5`}>
              {Array.from({ length: Math.min(5, Math.round(review.rating)) }, (_, index) => (
                <span key={index}>★</span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
