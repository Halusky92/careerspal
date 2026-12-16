export type HeroFace = {
  name: string;
  slug: string;
  logo: string;
};

/**
 * The six logos under “Find my next role”.
 * Files and order are fixed. Do not load them from the board, sort them,
 * or replace them when sourcing changes a company logo.
 */
export const HERO_COMPANY_FACES: HeroFace[] = [
  { name: "Microsoft", slug: "microsoft", logo: "/hero-companies/microsoft.png" },
  { name: "Stripe", slug: "stripe", logo: "/hero-companies/stripe.png" },
  { name: "Airbnb", slug: "airbnb", logo: "/hero-companies/airbnb.png" },
  { name: "DoorDash USA", slug: "doordash-usa", logo: "/hero-companies/doordash-usa.png" },
  { name: "Dropbox", slug: "dropbox", logo: "/hero-companies/dropbox.png" },
  { name: "GitLab", slug: "gitlab", logo: "/hero-companies/gitlab.png" },
];
