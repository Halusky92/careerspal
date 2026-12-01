/**
 * Public niche is a title that itself names one of these families:
 * Revenue Operations, RevOps, Sales Operations, Product Ops, Business Operations,
 * Business Systems, GTM Operations, or Chief of Staff.
 * A generic Operations title does not pass. Description must not rescue it.
 * A job that fails stays stored. This gate only decides what is public, so a later
 * widening of the list brings those roles back without another import.
 */

const TITLE_ON_NICHE = [
  /\bchief of staff\b/i,
  /\brevops\b/i,
  /\brevenue operations\b/i,
  /\brevenue ops\b/i,
  /\bsales operations\b/i,
  /\bsales ops\b/i,
  /\bproduct ops\b/i,
  /\bproduct operations\b/i,
  /\bbusiness operations\b/i,
  /\bbizops\b/i,
  /\bbiz ops\b/i,
  /\bgtm operations\b/i,
  /\bgtm ops\b/i,
  /\bgo-to-market operations\b/i,
  /\bgo-to-market ops\b/i,
  /\bbusiness systems\b/i,
];

const TITLE_FALSE_FRIENDS = [
  /\blegal operations\b/i,
  /\bpeople operations\b/i,
  /\bpeople ops\b/i,
  /\btalent operations\b/i,
  /\btalent ops\b/i,
  /\brecruiting operations\b/i,
  /\btrading operations\b/i,
  /\bbroker[- ]dealer\b/i,
  /\bhr operations\b/i,
  /\bhr ops\b/i,
  /\bit operations\b/i,
  /\bit systems\b/i,
  /\bwarehouse\b/i,
  /\bstore operations\b/i,
  /\bflight operations\b/i,
  /\bsecurity operations\b/i,
  /\bthreat operations\b/i,
  /\bsecurity automation\b/i,
  /\bnetwork operations\b/i,
  /\bplant operations\b/i,
  /\bmanufacturing operations\b/i,
  /\bproduction operations\b/i,
  /\bclinical operations\b/i,
  /\bclinical\b/i,
  /\baba operations\b/i,
  /\bpharmac(?:ist|y)\b/i,
  /\bphysician\b/i,
  /\bnurs(?:e|ing)\b/i,
  /\bcustomer success\b(?!\s+operations\b)/i,
  /\bsurgical operations\b/i,
  /\brestaurant operations\b/i,
  /\bhotel operations\b/i,
  /\b(qa|sdet)\b/i,
  /\bquality assurance\b/i,
  /\bquality automation\b/i,
  /\btest automation\b/i,
  /\bfixed income\b/i,
  /\brecruiting\b/i,
  /\bfinance (strategy|operations|ops)\b/i,
  /\bfield operations\b/i,
  /\bexecutive assistant\b/i,
  /\badministrative assistant\b/i,
  /\bpersonal assistant\b/i,
  /\bpermit operations\b/i,
  /\bpermitting operations\b/i,
  /\bsite operations\b/i,
  /\bpayroll\b/i,
  /\bfirmware\b/i,
  /\bembedded\b/i,
  /\bbenefits operations\b/i,
  /\btreasury\b/i,
  /\bcredit operations\b/i,
];

const TITLE_OFF_NICHE = [
  /\bsoftware engineer\b/i,
  /\bstaff software\b/i,
  /\bprincipal software\b/i,
  /\bfrontend engineer\b/i,
  /\bfront-end engineer\b/i,
  /\bbackend engineer\b/i,
  /\bback-end engineer\b/i,
  /\bfull[-\s]?stack\b/i,
  /\bios engineer\b/i,
  /\bandroid engineer\b/i,
  /\bmobile engineer\b/i,
  /\bplatform engineer\b/i,
  /\bsecurity engineer\b/i,
  /\bdevops engineer\b/i,
  /\bsite reliability\b/i,
  /\bml engineer\b/i,
  /\bmachine learning\b/i,
  /\bdata scientist\b/i,
  /\bdata science\b/i,
  /\bsolutions architect\b/i,
  /\bsolutions architecture\b/i,
  /\bproduct manager\b/i,
  /\baccountant\b/i,
  /\bsales engineer\b/i,
  /\baccount executive\b/i,
  /\bsales development\b/i,
  /\b(sdr|bdr)\b/i,
  /\bcustomer success manager\b/i,
  /\bcustomer support\b/i,
  /\btechnical support\b/i,
  /\bhead of marketing\b/i,
  /\bproduct marketing manager\b/i,
  /\bdesign engineer\b/i,
  /\bfinance (and|&) strategy\b/i,
  /\bcontroller\b/i,
  /\brecruiter\b/i,
  /\btalent acquisition\b/i,
  /\bcreative program manager\b/i,
  /\brenewal manager\b/i,
  /\bworkplace experience\b/i,
  /\bcompliance lead\b/i,
  /\bsourcing manager\b/i,
  /\bprocurement\b/i,
];

const TITLE_ENGINEER_GENERIC = /\bengineer(s|ing)?\b/i;
const TITLE_ENGINEER_ALLOWED = /\b(automation|operations|sales ops|revenue|workflow|revops|technical operations)\b/i;

const OFF_NICHE_CATEGORIES = new Set(["Engineering & AI", "Finance & Admin", "Other", "Operations, Engineering"]);

export type NicheJobInput = {
  title?: string | null;
  category?: string | null;
  description?: string | null;
};

const hasPositiveNicheTitle = (title: string) => TITLE_ON_NICHE.some((re) => re.test(title));

export function isOffNicheTitle(title?: string | null): boolean {
  const t = (title || "").trim();
  if (!t) return true;
  if (TITLE_FALSE_FRIENDS.some((re) => re.test(t))) return true;
  if (TITLE_OFF_NICHE.some((re) => re.test(t))) return true;
  if (TITLE_ENGINEER_GENERIC.test(t) && !TITLE_ENGINEER_ALLOWED.test(t)) return true;
  if (/\bsales\b/i.test(t) && !/\b(sales ops|sales operations|revops|revenue operations)\b/i.test(t)) return true;
  return false;
}

export function isOnNicheJob(job: NicheJobInput): boolean {
  const title = (job.title || "").trim();
  if (!title) return false;
  if (isOffNicheTitle(title)) return false;
  if (OFF_NICHE_CATEGORIES.has((job.category || "").trim()) && !hasPositiveNicheTitle(title)) return false;
  return hasPositiveNicheTitle(title);
}

export function offNicheReason(job: NicheJobInput): string {
  const title = (job.title || "").trim();
  if (!title) return "missing_title";
  if (isOffNicheTitle(title)) return "off_niche_title";
  if (!hasPositiveNicheTitle(title)) return "off_niche_no_title_signal";
  if (!isOnNicheJob(job)) return "off_niche_mapping";
  return "on_niche";
}

export const NICHE_BOARD_LINE =
  "RevOps, Sales Operations, Product Ops, Business Operations, Business Systems, GTM Operations, and Chief of Staff";

export const NICHE_REJECT_MESSAGE = `This board is for ${NICHE_BOARD_LINE} roles.`;
