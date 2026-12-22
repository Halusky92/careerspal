/**
 * CareersPal public niche: Ops / Systems / Automation / RevOps / Product Ops / Chief of Staff.
 * Founder's Associate and CEO Office titles are in that family.
 * Title is the gate. Description must not rescue an off-niche role.
 * A generic "GTM Engineer" title is the exception: it is on-niche only when
 * the posting itself is go-to-market systems or internal-process automation.
 * Default is reject: a job is on-niche only with a positive title match.
 */

const TITLE_ON_NICHE = [
  /\bchief of staff\b/i,
  /\bfounder'?s associate\b/i,
  /\bceo office\b/i,
  /\brevops\b/i,
  /\brevenue operations\b/i,
  /\bsales operations\b/i,
  /\bsales ops\b/i,
  /\bmarketing operations\b/i,
  /\bmarketing ops\b/i,
  /\bproduct ops\b/i,
  /\bproduct operations\b/i,
  /\bbusiness operations\b/i,
  /\bbizops\b/i,
  /\bbiz ops\b/i,
  /\bgtm operations\b/i,
  /\bgo-to-market operations\b/i,
  /\bcustomer operations\b/i,
  /\bcustomer success operations\b/i,
  /\bcs ops\b/i,
  /\bsuccess ops\b/i,
  /\br&d operations\b/i,
  /\bresearch operations\b/i,
  /\bstrategy (and|&) operations\b/i,
  /\bstrategy operations\b/i,
  /\btechnical operations\b/i,
  /\bsupport operations\b/i,
  /\brevenue operations\b/i,
  /\bdeal desk\b/i,
  /\bbusiness systems\b/i,
  /\bgtm systems\b/i,
  /\bsalesforce\s+(?:admin(?:istrat(?:or|ion))?|developer)s?\b/i,
  /\bsystems analyst\b/i,
  /\bworkflow automation\b/i,
  /\boperations (manager|lead|director|analyst|specialist|coordinator|partner|program|engineer)\b/i,
  /\boperations\b.{0,40}\b(manager|lead|director|analyst|specialist|coordinator|partner|engineer)\b/i,
  /\b(head|vp|director|manager|lead) of operations\b/i,
  /\binternal tools\b/i,
  /\bworkflow (specialist|engineer|manager|lead)\b/i,
  /\bops (manager|lead|director|analyst|specialist|partner|engineer)\b/i,
  /\b(sales|marketing|customer|revenue|product|business|gtm) ops\b/i,
  /\bautomation (engineer|specialist|manager|lead|ops)\b/i,
  /\bchief operating officer\b/i,
  /\binternal operations\b/i,
];

const TITLE_ON_NICHE_COMBO = [
  { need: /\bprogram manager\b/i, with: /\b(operations|ops|revops|gtm|revenue)\b/i },
  { need: /\bsystems architect\b/i, with: /\b(ops|operations|automation|zapier|make|notion|workflow)\b/i },
  { need: /\bintegration(s)? (engineer|specialist|manager)\b/i, with: /\b(ops|operations|workflow|zapier|make|workday|salesforce)\b/i },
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
const GTM_ENGINEER_TITLE = /\bgtm engineer\b/i;
/** The work, not the title. A product-engineering or content posting does not match. */
const CLEAR_GTM_OR_PROCESS =
  /\b(go-to-market|gtm systems|gtm operations|revenue operations|revops|workflow automation|process automation|internal tools|business systems)\b/i;
const GTM_BUILD_SIGNAL = /\b(automations?|workflows?|internal tools|systems)\b/i;

/** Generic GTM Engineer titles are fetched so the posting can be read. Recruiting titles are not. */
export function gtmEngineerTitleNeedsPosting(title?: string | null): boolean {
  const name = (title || "").trim();
  if (!GTM_ENGINEER_TITLE.test(name)) return false;
  return !TITLE_FALSE_FRIENDS.some((re) => re.test(name));
}

/** On-niche only when this GTM Engineer posting is GTM systems or internal-process automation. */
export function gtmEngineerPostingIsClear(title?: string | null, description?: string | null): boolean {
  if (!gtmEngineerTitleNeedsPosting(title)) return false;
  const body = description || "";
  return CLEAR_GTM_OR_PROCESS.test(body) && GTM_BUILD_SIGNAL.test(body);
}

const ENTERPRISE_APPLICATIONS_TITLE = /\benterprise applications?\b/i;
/** Internal enterprise systems, not a customer product that happens to use the words. */
const ENTERPRISE_SYSTEM =
  /\b(salesforce|servicenow|netsuite|workday|workato|coupa|successfactors|business systems|enterprise applications?)\b/i;
const ENTERPRISE_PRACTICE = /\b(administrat|integrations?|workflows?|saas|procurement|business process)\b/i;

/** Enterprise-applications titles are fetched so the posting can be read. Software-engineering and recruiting titles are not. */
export function enterpriseApplicationsTitleNeedsPosting(title?: string | null): boolean {
  const name = (title || "").trim();
  if (!ENTERPRISE_APPLICATIONS_TITLE.test(name)) return false;
  if (TITLE_FALSE_FRIENDS.some((re) => re.test(name))) return false;
  if (TITLE_OFF_NICHE.some((re) => re.test(name))) return false;
  return true;
}

/** On-niche only when this enterprise-applications posting is that systems work. */
export function enterpriseApplicationsPostingIsClear(title?: string | null, description?: string | null): boolean {
  if (!enterpriseApplicationsTitleNeedsPosting(title)) return false;
  const body = description || "";
  return ENTERPRISE_SYSTEM.test(body) && ENTERPRISE_PRACTICE.test(body);
}

const OFF_NICHE_CATEGORIES = new Set(["Engineering & AI", "Finance & Admin", "Other", "Operations, Engineering"]);

export type NicheJobInput = {
  title?: string | null;
  category?: string | null;
  description?: string | null;
};

const hasPositiveNicheTitle = (title: string) => {
  if (TITLE_ON_NICHE.some((re) => re.test(title))) return true;
  return TITLE_ON_NICHE_COMBO.some((rule) => rule.need.test(title) && rule.with.test(title));
};

/** GTM systems, business systems, Salesforce admin/developer, and deal desk stay in the niche. */
function countsAsSystemsTitle(title: string) {
  return (
    /\bgtm systems\b/i.test(title) ||
    /\bbusiness systems\b/i.test(title) ||
    /\bsalesforce\s+(?:admin(?:istrat(?:or|ion))?|developer)s?\b/i.test(title) ||
    /\bdeal desk\b/i.test(title)
  );
}

export function isOffNicheTitle(title?: string | null): boolean {
  const t = (title || "").trim();
  if (!t) return true;
  if (TITLE_FALSE_FRIENDS.some((re) => re.test(t))) return true;
  if (countsAsSystemsTitle(t)) return false;
  if (TITLE_OFF_NICHE.some((re) => re.test(t))) return true;
  if (TITLE_ENGINEER_GENERIC.test(t) && !TITLE_ENGINEER_ALLOWED.test(t)) return true;
  if (/\bsales\b/i.test(t) && !/\b(sales ops|sales operations|revops|revenue operations)\b/i.test(t)) return true;
  return false;
}

/** A blank title still needs the posting. A generic GTM Engineer title does too. A title outside the niche does not. */
export function titleNeedsBoardDetail(title?: string | null): boolean {
  const value = (title || "").trim();
  if (!value) return true;
  if (gtmEngineerTitleNeedsPosting(value)) return true;
  if (enterpriseApplicationsTitleNeedsPosting(value)) return true;
  return isOnNicheJob({ title: value, category: null, description: null });
}

export function isOnNicheJob(job: NicheJobInput): boolean {
  const title = (job.title || "").trim();
  if (!title) return false;
  if (gtmEngineerPostingIsClear(title, job.description)) return true;
  if (enterpriseApplicationsPostingIsClear(title, job.description)) return true;
  if (isOffNicheTitle(title)) return false;
  if (OFF_NICHE_CATEGORIES.has((job.category || "").trim()) && !hasPositiveNicheTitle(title)) return false;
  return hasPositiveNicheTitle(title);
}

/**
 * Catalog cards drop the posting body after the niche check.
 * A GTM Engineer or enterprise-applications card already passed that check,
 * so an empty description is not a reason to hide the role again.
 */
export function isListedOnNicheJob(job: NicheJobInput): boolean {
  if ((job.description || "").trim()) return isOnNicheJob(job);
  if (gtmEngineerTitleNeedsPosting(job.title) || enterpriseApplicationsTitleNeedsPosting(job.title)) return true;
  return isOnNicheJob(job);
}

export function offNicheReason(job: NicheJobInput): string {
  const title = (job.title || "").trim();
  if (!title) return "missing_title";
  if (gtmEngineerPostingIsClear(title, job.description)) return "on_niche";
  if (enterpriseApplicationsPostingIsClear(title, job.description)) return "on_niche";
  if (isOffNicheTitle(title)) return "off_niche_title";
  if (!hasPositiveNicheTitle(title)) return "off_niche_no_title_signal";
  if (!isOnNicheJob(job)) return "off_niche_mapping";
  return "on_niche";
}

export const NICHE_REJECT_MESSAGE =
  "This board is for Ops, Systems, Automation, RevOps, Product Ops, and Chief of Staff roles.";
